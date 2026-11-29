package com.example.paytrack.ui

import android.content.Context
import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.ViewModelProvider
import androidx.lifecycle.viewModelScope
import com.example.paytrack.BuildConfig
import com.example.paytrack.data.AppUpdateState
import com.example.paytrack.data.AttendanceDayEntity
import com.example.paytrack.data.BangladeshHolidayService
import com.example.paytrack.data.CloudAttendanceDay
import com.example.paytrack.data.CloudBackupRepository
import com.example.paytrack.data.CloudPayrollConfig
import com.example.paytrack.data.CloudPayslip
import com.example.paytrack.data.CyclePayrollBreakdown
import com.example.paytrack.data.GitHubReleaseInfo
import com.example.paytrack.data.GitHubUpdateManager
import com.example.paytrack.data.GovtHoliday
import com.example.paytrack.data.NetworkMonitor
import com.example.paytrack.data.PayCycleDateHelper
import com.example.paytrack.data.PayCycleInfo
import com.example.paytrack.data.PayrollCalculator
import com.example.paytrack.data.PayrollConfigEntity
import com.example.paytrack.data.PayslipEntity
import com.example.paytrack.data.PayslipRepository
import com.example.paytrack.data.SalaryRevisionEntity
import com.example.paytrack.data.SyncMetadataEntity
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.Calendar

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

sealed interface SyncUiState {
    data object LocalOnly : SyncUiState
    data class OfflineCached(val hasPendingChanges: Boolean) : SyncUiState
    data object Syncing : SyncUiState
    data object PendingSync : SyncUiState
    data class Synced(val lastSyncedAtMillis: Long) : SyncUiState
}

@OptIn(ExperimentalCoroutinesApi::class)
class PayslipViewModel(
    private val repository: PayslipRepository,
    private val cloudRepositoryProvider: () -> CloudBackupRepository,
    private val networkMonitor: NetworkMonitor,
    initialUserId: String?,
    private val initialDisplayName: String
) : ViewModel() {

    private val activeUserId = MutableStateFlow(initialUserId)
    private val isSyncingNow = MutableStateFlow(false)
    private val syncMutex = Mutex()
    private var scheduledSyncJob: Job? = null

    val isOnline: StateFlow<Boolean> = networkMonitor.isOnline
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = networkMonitor.isCurrentlyOnline()
        )

    // 100% Room-backed StateFlows: instant offline reads with zero network delay
    val config: StateFlow<PayrollConfigEntity> = repository.payrollConfig
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = PayrollConfigEntity(employeeName = initialDisplayName)
        )

    val payslips: StateFlow<List<PayslipEntity>> = repository.allPayslips
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val attendanceDays: StateFlow<List<AttendanceDayEntity>> = repository.allAttendanceDays
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val salaryRevisions: StateFlow<List<SalaryRevisionEntity>> = repository.allSalaryRevisions
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = emptyList()
        )

    val syncMetadata: StateFlow<SyncMetadataEntity> = repository.syncMetadata
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = SyncMetadataEntity()
        )

    val syncUiState: StateFlow<SyncUiState> = combine(
        activeUserId,
        isOnline,
        isSyncingNow,
        syncMetadata
    ) { uid, online, syncing, meta ->
        when {
            uid.isNullOrBlank() -> SyncUiState.LocalOnly
            syncing -> SyncUiState.Syncing
            !online -> SyncUiState.OfflineCached(meta.hasPendingChanges)
            meta.hasPendingChanges -> SyncUiState.PendingSync
            else -> SyncUiState.Synced(meta.lastSyncedAtMillis)
        }
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(5000),
        initialValue = if (initialUserId.isNullOrBlank()) SyncUiState.LocalOnly else SyncUiState.OfflineCached(false)
    )

    val cloudConfigState: StateFlow<UiState<CloudPayrollConfig?>> = activeUserId
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                flowOf(UiState.Success(null))
            } else {
                cloudRepositoryProvider().observeCloudConfig(uid)
                    .map<CloudPayrollConfig?, UiState<CloudPayrollConfig?>> { UiState.Success(it) }
                    .catch { error ->
                        val firestoreError = generateSequence(error) { it.cause }
                            .filterIsInstance<FirebaseFirestoreException>()
                            .firstOrNull()
                        if (firestoreError == null && error is CancellationException) throw error
                        val rootError = firestoreError ?: error
                        Log.w(TAG, "Error observing cloud config", rootError)
                        emit(UiState.Error(rootError.message ?: "Offline or sync error"))
                    }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = if (initialUserId == null) UiState.Success(null) else UiState.Loading
        )

    val cloudPayslipsState: StateFlow<UiState<List<CloudPayslip>>> = activeUserId
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                flowOf(UiState.Success(emptyList()))
            } else {
                cloudRepositoryProvider().observeCloudPayslips(uid)
                    .map<List<CloudPayslip>, UiState<List<CloudPayslip>>> { UiState.Success(it) }
                    .catch { error ->
                        val firestoreError = generateSequence(error) { it.cause }
                            .filterIsInstance<FirebaseFirestoreException>()
                            .firstOrNull()
                        if (firestoreError == null && error is CancellationException) throw error
                        val rootError = firestoreError ?: error
                        Log.w(TAG, "Error observing cloud payslips", rootError)
                        emit(UiState.Error(rootError.message ?: "Offline or sync error"))
                    }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = if (initialUserId == null) UiState.Success(emptyList()) else UiState.Loading
        )

    val cloudAttendanceState: StateFlow<UiState<List<CloudAttendanceDay>>> = activeUserId
        .flatMapLatest { uid ->
            if (uid.isNullOrBlank()) {
                flowOf(UiState.Success(emptyList()))
            } else {
                cloudRepositoryProvider().observeCloudAttendanceDays(uid)
                    .map<List<CloudAttendanceDay>, UiState<List<CloudAttendanceDay>>> { UiState.Success(it) }
                    .catch { error ->
                        val firestoreError = generateSequence(error) { it.cause }
                            .filterIsInstance<FirebaseFirestoreException>()
                            .firstOrNull()
                        if (firestoreError == null && error is CancellationException) throw error
                        val rootError = firestoreError ?: error
                        Log.w(TAG, "Error observing cloud attendance days", rootError)
                        emit(UiState.Error(rootError.message ?: "Offline or sync error"))
                    }
            }
        }
        .stateIn(
            scope = viewModelScope,
            started = SharingStarted.WhileSubscribed(5000),
            initialValue = if (initialUserId == null) UiState.Success(emptyList()) else UiState.Loading
        )

    private val _updateState = MutableStateFlow<AppUpdateState>(AppUpdateState.Idle)
    val updateState: StateFlow<AppUpdateState> = _updateState.asStateFlow()

    private val _showUpdateDialog = MutableStateFlow(false)
    val showUpdateDialog: StateFlow<Boolean> = _showUpdateDialog.asStateFlow()

    private var lastAutoCheckedRepo: String? = null
    private var downloadJob: Job? = null

    private val _autoSyncBdHolidays = MutableStateFlow(true)
    val autoSyncBdHolidays: StateFlow<Boolean> = _autoSyncBdHolidays.asStateFlow()

    // Instant 0ms offline Gazette holidays loaded upfront so Calendar is immediately ready offline
    private val initialYear = Calendar.getInstance().get(Calendar.YEAR)
    private val _bdHolidays = MutableStateFlow(
        BangladeshHolidayService.offlineGazetteMap(initialYear) +
            BangladeshHolidayService.offlineGazetteMap(initialYear + 1)
    )
    val bdHolidays: StateFlow<Map<String, GovtHoliday>> = _bdHolidays.asStateFlow()

    private val _holidaySyncStatus = MutableStateFlow("BD Govt holidays ready (offline Gazette)")
    val holidaySyncStatus: StateFlow<String> = _holidaySyncStatus.asStateFlow()

    private val networkSyncedYears = mutableSetOf<Int>()

    private val _backupStatusMessage = MutableStateFlow<String?>(null)
    val backupStatusMessage: StateFlow<String?> = _backupStatusMessage.asStateFlow()

    private val _snackbarMessage = MutableStateFlow<String?>(null)
    val snackbarMessage: StateFlow<String?> = _snackbarMessage.asStateFlow()

    init {
        viewModelScope.launch {
            repository.initializeIfFirstLaunch(initialDisplayName)
        }
        startBackgroundSyncObserver()
        // Defer optional online holiday refresh so app startup has zero network delay
        viewModelScope.launch {
            delay(1800L)
            if (isOnline.value) {
                ensureHolidaysSyncedForYear(initialYear, forceRefresh = false)
            }
        }
    }

    /**
     * Automatically syncs Room local cache with Firestore in the background whenever the user
     * is signed in and has an active internet connection.
     */
    private fun startBackgroundSyncObserver() {
        viewModelScope.launch {
            combine(activeUserId, isOnline, syncMetadata) { uid, online, meta ->
                Triple(uid, online, meta)
            }.collect { (uid, online, meta) ->
                if (uid.isNullOrBlank() || !online) return@collect
                if (meta.hasPendingChanges) {
                    scheduleDebouncedBackgroundPush(uid)
                } else if (meta.lastSyncedUserId != uid) {
                    pullCloudCacheInBackground(uid)
                }
            }
        }
    }

    private fun scheduleDebouncedBackgroundPush(uid: String) {
        scheduledSyncJob?.cancel()
        scheduledSyncJob = viewModelScope.launch {
            delay(800L)
            if (!isOnline.value || activeUserId.value != uid) return@launch
            pushLocalCacheToCloudInternal(uid = uid, userInitiated = false)
        }
    }

    private suspend fun pullCloudCacheInBackground(uid: String) {
        syncMutex.withLock {
            if (!isOnline.value || activeUserId.value != uid) return
            val meta = repository.getSyncMetadataOnce()
            if (meta.hasPendingChanges) return
            isSyncingNow.value = true
            try {
                val result = cloudRepositoryProvider().fetchCloudSnapshotOnce(uid)
                result.onSuccess { snapshot ->
                    val hasCloudData = snapshot.config != null ||
                        snapshot.payslips.isNotEmpty() ||
                        snapshot.attendanceDays.isNotEmpty()
                    if (hasCloudData) {
                        repository.mergeCloudCacheIntoLocal(
                            cloudConfig = snapshot.config,
                            cloudSlips = snapshot.payslips,
                            cloudDays = snapshot.attendanceDays
                        )
                    }
                    repository.markSynced(uid)
                }
            } finally {
                isSyncingNow.value = false
            }
        }
    }

    private suspend fun pushLocalCacheToCloudInternal(
        uid: String,
        userInitiated: Boolean
    ) {
        syncMutex.withLock {
            if (!isOnline.value) {
                if (userInitiated) {
                    _backupStatusMessage.value = "Offline — changes stay cached locally and will sync automatically when connected."
                }
                return
            }
            if (activeUserId.value != uid) return

            isSyncingNow.value = true
            if (userInitiated) {
                _backupStatusMessage.value = "Syncing local cache with Cloud..."
            }
            try {
                val cloudRepo = cloudRepositoryProvider()
                val currentConfig = repository.getPayrollConfigOnce()
                val currentPayslips = repository.getAllPayslipsOnce()
                val currentDays = repository.getAllAttendanceDaysOnce()
                val pendingDeletes = repository.getPendingDeletedMonthOrdersOnce()

                val configResult = cloudRepo.backupConfigToCloud(uid, currentConfig)
                val slipsResult = cloudRepo.backupPayslipsToCloud(uid, currentPayslips)
                val daysResult = cloudRepo.backupAttendanceDaysToCloud(uid, currentDays)

                var allDeletesSucceeded = true
                for (deletedMonth in pendingDeletes) {
                    val delRes = cloudRepo.deletePayslipFromCloud(uid, deletedMonth)
                    if (delRes.isSuccess) {
                        repository.clearPendingDeletedMonthOrder(deletedMonth)
                    } else {
                        allDeletesSucceeded = false
                    }
                }

                if (configResult.isSuccess && slipsResult.isSuccess && daysResult.isSuccess && allDeletesSucceeded) {
                    repository.markSynced(uid)
                    if (userInitiated) {
                        _backupStatusMessage.value =
                            "Synced ${slipsResult.getOrDefault(0)} payslips & ${daysResult.getOrDefault(0)} calendar days to Cloud!"
                    }
                } else {
                    val err = configResult.exceptionOrNull()?.message
                        ?: slipsResult.exceptionOrNull()?.message
                        ?: daysResult.exceptionOrNull()?.message
                        ?: "Check your internet connection"
                    Log.w(TAG, "Background sync incomplete: $err")
                    if (userInitiated) {
                        _backupStatusMessage.value = "Sync failed: $err"
                    }
                }
            } finally {
                isSyncingNow.value = false
            }
        }
    }

    fun onAuthUserChanged(userId: String?, displayName: String) {
        val previousUid = activeUserId.value
        if (userId.isNullOrBlank()) {
            scheduledSyncJob?.cancel()
            activeUserId.value = null
            if (!previousUid.isNullOrBlank()) {
                viewModelScope.launch {
                    syncMutex.withLock {
                        repository.resetLocalCacheForAccount("")
                    }
                }
            }
            return
        }

        viewModelScope.launch {
            syncMutex.withLock {
                val meta = repository.getSyncMetadataOnce()
                val switchedAccount =
                    (!previousUid.isNullOrBlank() && previousUid != userId) ||
                        (meta.lastSyncedUserId.isNotBlank() && meta.lastSyncedUserId != userId)
                if (switchedAccount) {
                    repository.resetLocalCacheForAccount(displayName)
                } else if (displayName.isNotBlank()) {
                    val cfg = repository.getPayrollConfigOnce()
                    if (cfg.employeeName.isBlank() || cfg.employeeName == "Employee") {
                        repository.savePayrollConfig(
                            cfg.copy(employeeName = displayName),
                            markDirty = false
                        )
                    }
                }
            }
            activeUserId.value = userId
        }
    }

    fun clearSnackbar() {
        _snackbarMessage.value = null
    }

    // --- Effective-Date Salary Changes / Raises ---

    fun scheduleSalaryChange(
        year: Int,
        month1Based: Int,
        basicSalary: Double,
        houseRent: Double,
        medicalAllowance: Double,
        otherFixedAllowance: Double,
        otDivisor: Double,
        customOtRate: Double,
        transportRate: Double,
        foodRate: Double,
        note: String
    ) {
        viewModelScope.launch {
            val cycle = PayCycleDateHelper.generateCycle(year, month1Based, config.value.cycleStartDay)
            val revision = SalaryRevisionEntity(
                effectiveMonthOrder = cycle.monthOrder,
                effectiveLabel = cycle.monthTitle,
                basicSalary = PayrollCalculator.round2(basicSalary),
                houseRent = PayrollCalculator.round2(houseRent),
                medicalAllowance = PayrollCalculator.round2(medicalAllowance),
                otherFixedAllowance = PayrollCalculator.round2(otherFixedAllowance),
                otDivisor = otDivisor,
                customOtRate = PayrollCalculator.round2(customOtRate),
                transportRate = PayrollCalculator.round2(transportRate),
                foodRate = PayrollCalculator.round2(foodRate),
                note = note.trim().ifEmpty { "Salary updated" }
            )
            repository.upsertSalaryRevision(revision)
            _snackbarMessage.value =
                "New salary set starting ${cycle.monthTitle} (past months unchanged)"
        }
    }

    fun deleteSalaryRevision(monthOrder: Int) {
        viewModelScope.launch {
            repository.deleteSalaryRevision(monthOrder)
            _snackbarMessage.value = "Removed scheduled salary change"
        }
    }

    // --- GitHub Release Auto-Updater ---

    fun checkForGitHubUpdate(
        context: Context,
        userInitiated: Boolean
    ) {
        val repoSlug = GitHubUpdateManager.normalizeRepoSlug(BuildConfig.GITHUB_RELEASE_REPO)

        if (!userInitiated) {
            if (!config.value.autoCheckUpdates) return
            if (!GitHubUpdateManager.isValidRepoSlug(repoSlug)) return
            if (!GitHubUpdateManager.hasInternetConnection(context)) return
            if (lastAutoCheckedRepo == repoSlug) return
            lastAutoCheckedRepo = repoSlug
        } else {
            if (!GitHubUpdateManager.hasInternetConnection(context)) {
                val msg = "You're offline. Connect to internet to check for updates."
                _updateState.value = AppUpdateState.Error(msg)
                _snackbarMessage.value = msg
                return
            }
        }

        if (_updateState.value is AppUpdateState.Downloading) return

        viewModelScope.launch {
            _updateState.value = AppUpdateState.Checking
            val result = GitHubUpdateManager.checkLatestRelease(
                repoSlug = repoSlug,
                currentVersionName = BuildConfig.VERSION_NAME
            )
            result.fold(
                onSuccess = { release ->
                    if (release != null) {
                        _updateState.value = AppUpdateState.UpdateAvailable(release)
                        _showUpdateDialog.value = true
                    } else {
                        _updateState.value = AppUpdateState.UpToDate(BuildConfig.VERSION_NAME)
                        if (userInitiated) {
                            _snackbarMessage.value = "PayTrack v${BuildConfig.VERSION_NAME} is up to date"
                        }
                    }
                },
                onFailure = { err ->
                    val message = err.message ?: "Failed to check GitHub Releases."
                    if (userInitiated) {
                        _updateState.value = AppUpdateState.Error(message)
                        _snackbarMessage.value = message
                    } else {
                        Log.w(TAG, "Silent auto-update check skipped: $message")
                        _updateState.value = AppUpdateState.Idle
                    }
                }
            )
        }
    }

    fun startApkDownloadAndInstall(context: Context, release: GitHubReleaseInfo) {
        if (!GitHubUpdateManager.hasInternetConnection(context)) {
            _updateState.value = AppUpdateState.Error("Internet connection lost before download started.")
            return
        }
        downloadJob?.cancel()
        downloadJob = viewModelScope.launch {
            _updateState.value = AppUpdateState.Downloading(
                release = release,
                progressPercent = 0,
                downloadedBytes = 0L,
                totalBytes = release.apkSizeBytes
            )
            val result = GitHubUpdateManager.downloadApk(
                context = context.applicationContext,
                release = release,
                onProgress = { percent, downloaded, total ->
                    _updateState.value = AppUpdateState.Downloading(
                        release = release,
                        progressPercent = percent,
                        downloadedBytes = downloaded,
                        totalBytes = total
                    )
                }
            )
            result.fold(
                onSuccess = { apkFile ->
                    val canInstall = GitHubUpdateManager.canInstallPackages(context)
                    val signaturesMatch = GitHubUpdateManager.doApkSignaturesMatchInstalledApp(context, apkFile)
                    _updateState.value = AppUpdateState.ReadyToInstall(
                        release = release,
                        apkFile = apkFile,
                        needsUnknownSourcesPermission = !canInstall,
                        signatureMismatch = !signaturesMatch
                    )
                    if (canInstall && signaturesMatch) {
                        val launchRes = GitHubUpdateManager.launchApkInstaller(context, apkFile)
                        if (launchRes.isFailure) {
                            _updateState.value = AppUpdateState.Error(
                                launchRes.exceptionOrNull()?.message ?: "Could not open Android package installer."
                            )
                        }
                    }
                },
                onFailure = { err ->
                    _updateState.value = AppUpdateState.Error(
                        err.message ?: "APK download failed. Please retry."
                    )
                }
            )
        }
    }

    fun triggerPendingApkInstall(context: Context) {
        val current = _updateState.value
        if (current !is AppUpdateState.ReadyToInstall) return

        if (!GitHubUpdateManager.canInstallPackages(context)) {
            _updateState.value = current.copy(needsUnknownSourcesPermission = true)
            GitHubUpdateManager.openUnknownAppSourcesSettings(context)
            return
        }

        _updateState.value = current.copy(needsUnknownSourcesPermission = false)
        val launchRes = GitHubUpdateManager.launchApkInstaller(context, current.apkFile)
        if (launchRes.isFailure) {
            _updateState.value = AppUpdateState.Error(
                launchRes.exceptionOrNull()?.message ?: "Could not launch system installer."
            )
        }
    }

    fun dismissUpdateDialog() {
        _showUpdateDialog.value = false
    }

    fun reopenUpdateDialog() {
        when (_updateState.value) {
            is AppUpdateState.UpdateAvailable,
            is AppUpdateState.Downloading,
            is AppUpdateState.ReadyToInstall -> _showUpdateDialog.value = true
            else -> Unit
        }
    }

    // --- Bangladesh Govt Holiday Sync (Offline-first) ---

    fun setAutoSyncBdHolidays(enabled: Boolean) {
        _autoSyncBdHolidays.value = enabled
        if (enabled) {
            val currentYear = Calendar.getInstance().get(Calendar.YEAR)
            ensureHolidaysSyncedForYear(currentYear, forceRefresh = true)
        } else {
            _holidaySyncStatus.value = "BD Govt holiday auto-sync paused"
        }
    }

    fun ensureHolidaysSyncedForYear(year: Int, forceRefresh: Boolean = false) {
        if (!_autoSyncBdHolidays.value && !forceRefresh) return

        // Always populate offline Gazette immediately (0ms)
        val offlineMap = BangladeshHolidayService.offlineGazetteMap(year)
        if (offlineMap.isNotEmpty()) {
            val merged = _bdHolidays.value.toMutableMap()
            offlineMap.forEach { (k, v) -> merged.putIfAbsent(k, v) }
            _bdHolidays.value = merged
        }

        if (!forceRefresh && year in networkSyncedYears) return
        if (!isOnline.value && !forceRefresh) return

        viewModelScope.launch {
            if (forceRefresh) {
                _holidaySyncStatus.value = "Refreshing $year BD Govt holidays..."
            }
            val result = BangladeshHolidayService.syncHolidaysForYear(year)
            networkSyncedYears.add(year)
            val updated = _bdHolidays.value.toMutableMap()
            updated.putAll(result.holidays)
            _bdHolidays.value = updated
            val sourceLabel = if (result.syncedFromNetwork) "Online + Gazette" else "Offline Gazette"
            _holidaySyncStatus.value = "${result.holidays.size} BD Govt holidays ($sourceLabel)"
        }
    }

    // --- Config, Calendar & Payslips (Room-first writes, automatic background Firestore sync) ---

    fun saveConfig(updatedConfig: PayrollConfigEntity) {
        viewModelScope.launch {
            val normalized = updatedConfig.copy(
                githubRepo = BuildConfig.GITHUB_RELEASE_REPO
            )
            repository.savePayrollConfig(normalized, markDirty = true)
            _snackbarMessage.value = "Settings saved locally"
        }
    }

    fun applyPreset(preset: PayrollConfigEntity) {
        viewModelScope.launch {
            val current = repository.getPayrollConfigOnce()
            val merged = preset.copy(
                id = 1,
                employeeName = current.employeeName.ifBlank { initialDisplayName },
                employeeId = current.employeeId,
                githubRepo = BuildConfig.GITHUB_RELEASE_REPO,
                autoCheckUpdates = current.autoCheckUpdates
            )
            repository.savePayrollConfig(merged, markDirty = true)
            _snackbarMessage.value = "Applied '${preset.companyName}' template"
        }
    }

    fun saveAttendanceDay(day: AttendanceDayEntity) {
        viewModelScope.launch {
            repository.upsertAttendanceDay(day, markDirty = true)
            _snackbarMessage.value = "Saved ${day.dateKey}"
        }
    }

    fun saveCycleAsPayslip(
        cycle: PayCycleInfo,
        breakdown: CyclePayrollBreakdown,
        workingDays: Double,
        absentDays: Double,
        lateDays: Double,
        weeklyOffDays: Double,
        holidayDays: Double,
        cOffDays: Double,
        otHours: Double
    ) {
        viewModelScope.launch {
            val baseConfig = repository.getPayrollConfigOnce()
            val revisions = repository.getAllSalaryRevisionsOnce()
            val activeConfig = PayrollCalculator.effectiveConfigForMonth(baseConfig, revisions, cycle.monthOrder)
            val slip = PayslipEntity(
                slipNumber = "PAY/${cycle.monthOrder}",
                monthOrder = cycle.monthOrder,
                monthTitleEn = cycle.monthTitle,
                periodStart = cycle.periodStart,
                periodEnd = cycle.periodEnd,
                cycleCalendarDays = cycle.dates.size,
                workingDays = workingDays,
                totalAbsentDays = absentDays,
                basicAbsentDays = absentDays,
                lateDays = lateDays,
                fridayDays = weeklyOffDays,
                holidayDays = holidayDays,
                cOffDays = cOffDays,
                adjustmentDays = 0.0,
                otHours = otHours,
                payableDays = workingDays + weeklyOffDays + holidayDays + cOffDays,
                basicSalary = breakdown.basicSalary,
                houseRent = breakdown.houseRent,
                medicalAllowance = breakdown.medicalAllowance,
                otRate = breakdown.otRate,
                transportDailyRate = activeConfig.transportRate,
                foodDailyRate = activeConfig.foodRate,
                otherAllowance = breakdown.otherFixedAllowance,
                attendanceBonus = breakdown.attendanceBonusEarned,
                printedOvertimeAmount = breakdown.otAmount,
                printedTransportAllowance = breakdown.transportAmount,
                printedFoodAllowance = breakdown.foodAmount,
                printedGrossEarnings = breakdown.grossEarnings,
                printedAbsentDeduction = breakdown.absentDeduction,
                taxDeduction = breakdown.taxDeduction,
                fixedDeduction = breakdown.fixedDeduction,
                printedNetPayable = breakdown.netPayable,
                absentRule = activeConfig.absentRule,
                verified = true,
                note = "Saved from Calendar (${cycle.dates.size}d)"
            )
            repository.upsertPayslipForMonth(slip, markDirty = true)
            _snackbarMessage.value = "Saved ${cycle.monthTitle}"
        }
    }

    fun addOrUpdateMonthlyPayslip(
        year: Int,
        month1Based: Int,
        slipNumber: String,
        workingDays: Double,
        absentDays: Double,
        lateDays: Double,
        weeklyOffDays: Double,
        holidayDays: Double,
        cOffDays: Double,
        otHours: Double,
        note: String
    ) {
        viewModelScope.launch {
            val baseConfig = repository.getPayrollConfigOnce()
            val revisions = repository.getAllSalaryRevisionsOnce()
            val cycle = PayCycleDateHelper.generateCycle(year, month1Based, baseConfig.cycleStartDay)
            val activeConfig = PayrollCalculator.effectiveConfigForMonth(baseConfig, revisions, cycle.monthOrder)
            val breakdown = PayrollCalculator.calculateCyclePayroll(
                config = activeConfig,
                cycleCalendarDays = cycle.dates.size,
                workingDays = workingDays,
                absentDays = absentDays,
                lateDays = lateDays,
                otHours = otHours
            )
            val slip = PayslipEntity(
                slipNumber = slipNumber.ifBlank { "PAY/${cycle.monthOrder}" },
                monthOrder = cycle.monthOrder,
                monthTitleEn = cycle.monthTitle,
                periodStart = cycle.periodStart,
                periodEnd = cycle.periodEnd,
                cycleCalendarDays = cycle.dates.size,
                workingDays = workingDays,
                totalAbsentDays = absentDays,
                basicAbsentDays = absentDays,
                lateDays = lateDays,
                fridayDays = weeklyOffDays,
                holidayDays = holidayDays,
                cOffDays = cOffDays,
                adjustmentDays = 0.0,
                otHours = otHours,
                payableDays = workingDays + weeklyOffDays + holidayDays + cOffDays,
                basicSalary = breakdown.basicSalary,
                houseRent = breakdown.houseRent,
                medicalAllowance = breakdown.medicalAllowance,
                otRate = breakdown.otRate,
                transportDailyRate = activeConfig.transportRate,
                foodDailyRate = activeConfig.foodRate,
                otherAllowance = breakdown.otherFixedAllowance,
                attendanceBonus = breakdown.attendanceBonusEarned,
                printedOvertimeAmount = breakdown.otAmount,
                printedTransportAllowance = breakdown.transportAmount,
                printedFoodAllowance = breakdown.foodAmount,
                printedGrossEarnings = breakdown.grossEarnings,
                printedAbsentDeduction = breakdown.absentDeduction,
                taxDeduction = breakdown.taxDeduction,
                fixedDeduction = breakdown.fixedDeduction,
                printedNetPayable = breakdown.netPayable,
                absentRule = activeConfig.absentRule,
                verified = true,
                note = note.ifBlank { "${cycle.dates.size}-day cycle" }
            )
            repository.upsertPayslipForMonth(slip, markDirty = true)
            _snackbarMessage.value = "Saved ${cycle.monthTitle} payslip"
        }
    }

    fun deletePayslip(id: Int) {
        viewModelScope.launch {
            repository.deletePayslip(id)
            _snackbarMessage.value = "Payslip removed"
        }
    }

    fun clearAllLocalRecords() {
        viewModelScope.launch {
            repository.clearAllLocalRecords()
            _snackbarMessage.value = "Cleared local payslips & calendar logs"
        }
    }

    fun backupToCloud() {
        val uid = activeUserId.value
        if (uid.isNullOrBlank()) {
            _backupStatusMessage.value = "Sign in with Google first to sync with Cloud."
            return
        }
        viewModelScope.launch {
            pushLocalCacheToCloudInternal(uid = uid, userInitiated = true)
        }
    }

    fun restoreFromCloud() {
        val uid = activeUserId.value
        if (uid.isNullOrBlank()) {
            _backupStatusMessage.value = "Sign in with Google first to restore from Cloud."
            return
        }
        if (!isOnline.value) {
            _backupStatusMessage.value = "You're offline. Connect to the internet to restore from Cloud."
            return
        }
        viewModelScope.launch {
            syncMutex.withLock {
                isSyncingNow.value = true
                _backupStatusMessage.value = "Restoring from Cloud..."
                try {
                    val result = cloudRepositoryProvider().fetchCloudSnapshotOnce(uid)
                    result.fold(
                        onSuccess = { snapshot ->
                            if (snapshot.config == null && snapshot.payslips.isEmpty() && snapshot.attendanceDays.isEmpty()) {
                                _backupStatusMessage.value = "No cloud backup found yet. Tap 'Sync Now' first."
                                return@fold
                            }
                            if (snapshot.config != null) {
                                repository.restoreConfigFromCloud(snapshot.config)
                            }
                            val activeConfig = repository.getPayrollConfigOnce()
                            if (snapshot.payslips.isNotEmpty()) {
                                repository.replacePayslipsFromCloud(snapshot.payslips, activeConfig)
                            }
                            if (snapshot.attendanceDays.isNotEmpty()) {
                                repository.replaceAttendanceFromCloud(snapshot.attendanceDays)
                            }
                            repository.markSynced(uid)
                            val cfgLabel = if (snapshot.config != null) "config, " else ""
                            _backupStatusMessage.value =
                                "Restored ${cfgLabel}${snapshot.payslips.size} payslips & ${snapshot.attendanceDays.size} calendar days!"
                        },
                        onFailure = { err ->
                            _backupStatusMessage.value = "Restore failed: ${err.message ?: "Check connection"}"
                        }
                    )
                } finally {
                    isSyncingNow.value = false
                }
            }
        }
    }

    class Factory(
        private val repository: PayslipRepository,
        private val cloudRepositoryProvider: () -> CloudBackupRepository,
        private val networkMonitor: NetworkMonitor,
        private val initialUserId: String?,
        private val initialDisplayName: String
    ) : ViewModelProvider.Factory {
        @Suppress("UNCHECKED_CAST")
        override fun <T : ViewModel> create(modelClass: Class<T>): T {
            return PayslipViewModel(
                repository = repository,
                cloudRepositoryProvider = cloudRepositoryProvider,
                networkMonitor = networkMonitor,
                initialUserId = initialUserId,
                initialDisplayName = initialDisplayName
            ) as T
        }
    }

    private companion object {
        const val TAG = "PayslipViewModel"
    }
}
