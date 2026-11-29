package com.example.paytrack.ui

import androidx.activity.compose.BackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.Dashboard
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.ReceiptLong
import androidx.compose.material.icons.filled.Tune
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.paytrack.R
import com.example.paytrack.data.AttendanceDayEntity
import com.example.paytrack.data.BiometricAvailability
import com.example.paytrack.data.GovtHoliday
import com.example.paytrack.data.PayCycleDateHelper
import com.example.paytrack.data.PayrollCalculator
import com.example.paytrack.data.PayrollConfigEntity
import com.example.paytrack.data.PayslipEntity
import com.example.paytrack.data.SalaryRevisionEntity
import com.example.paytrack.ui.theme.JetBrainsMono
import kotlinx.coroutines.delay
import java.util.Calendar

private data class CurrentMonthSummary(
    val monthTitle: String,
    val netPay: Double,
    val baseSalary: Double,
    val overtimePay: Double,
    val otHours: Double,
    val allowancesAndBonus: Double,
    val totalDeductions: Double,
    val workingDays: Double,
    val isSavedPayslip: Boolean
)

@Composable
fun PayTrackScreen(
    viewModel: PayslipViewModel,
    isSignedIn: Boolean,
    biometricLockEnabled: Boolean,
    biometricAvailability: BiometricAvailability,
    onToggleBiometricLock: (Boolean) -> Unit,
    onOpenBiometricSettings: () -> Unit,
    onLockNow: () -> Unit,
    onAuthSuccess: () -> Unit,
    onSignedOut: () -> Unit
) {
    val context = LocalContext.current
    val config by viewModel.config.collectAsStateWithLifecycle()
    val payslips by viewModel.payslips.collectAsStateWithLifecycle()
    val attendanceDays by viewModel.attendanceDays.collectAsStateWithLifecycle()
    val salaryRevisions by viewModel.salaryRevisions.collectAsStateWithLifecycle()
    val syncUiState by viewModel.syncUiState.collectAsStateWithLifecycle()
    val updateState by viewModel.updateState.collectAsStateWithLifecycle()
    val showUpdateDialog by viewModel.showUpdateDialog.collectAsStateWithLifecycle()
    val bdHolidays by viewModel.bdHolidays.collectAsStateWithLifecycle()
    val autoSyncBdHolidays by viewModel.autoSyncBdHolidays.collectAsStateWithLifecycle()
    val holidaySyncStatus by viewModel.holidaySyncStatus.collectAsStateWithLifecycle()
    val cloudConfigState by viewModel.cloudConfigState.collectAsStateWithLifecycle()
    val cloudPayslipsState by viewModel.cloudPayslipsState.collectAsStateWithLifecycle()
    val cloudAttendanceState by viewModel.cloudAttendanceState.collectAsStateWithLifecycle()
    val backupStatusMessage by viewModel.backupStatusMessage.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()

    var selectedTab by rememberSaveable { mutableIntStateOf(0) }
    var showAddPayslipDialog by remember { mutableStateOf(false) }
    val snackbarHostState = remember { SnackbarHostState() }

    // Defer GitHub Release check by 2.5s so app cold-start & offline launch stay instant
    LaunchedEffect(config.autoCheckUpdates) {
        if (config.autoCheckUpdates) {
            delay(2500L)
            viewModel.checkForGitHubUpdate(context = context, userInitiated = false)
        }
    }

    LaunchedEffect(snackbarMessage) {
        if (!snackbarMessage.isNullOrBlank()) {
            snackbarHostState.showSnackbar(snackbarMessage!!)
            viewModel.clearSnackbar()
        }
    }

    BackHandler(enabled = selectedTab != 0) {
        selectedTab = 0
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        bottomBar = {
            NavigationBar(
                containerColor = MaterialTheme.colorScheme.surface,
                modifier = Modifier.testTag("bottom_nav_bar")
            ) {
                NavigationBarItem(
                    selected = selectedTab == 0,
                    onClick = { selectedTab = 0 },
                    icon = {
                        Icon(
                            imageVector = Icons.Default.Dashboard,
                            contentDescription = stringResource(R.string.nav_dashboard)
                        )
                    },
                    label = { Text(stringResource(R.string.nav_dashboard)) },
                    modifier = Modifier.testTag("nav_tab_dashboard")
                )
                NavigationBarItem(
                    selected = selectedTab == 1,
                    onClick = { selectedTab = 1 },
                    icon = {
                        Icon(
                            imageVector = Icons.Default.CalendarMonth,
                            contentDescription = stringResource(R.string.nav_calendar)
                        )
                    },
                    label = { Text(stringResource(R.string.nav_calendar)) },
                    modifier = Modifier.testTag("nav_tab_calendar")
                )
                NavigationBarItem(
                    selected = selectedTab == 2,
                    onClick = { selectedTab = 2 },
                    icon = {
                        Icon(
                            imageVector = Icons.Default.Tune,
                            contentDescription = stringResource(R.string.nav_config)
                        )
                    },
                    label = { Text(stringResource(R.string.nav_config)) },
                    modifier = Modifier.testTag("nav_tab_config")
                )
                NavigationBarItem(
                    selected = selectedTab == 3,
                    onClick = { selectedTab = 3 },
                    icon = {
                        Icon(
                            imageVector = Icons.Default.CloudSync,
                            contentDescription = stringResource(R.string.nav_backup)
                        )
                    },
                    label = { Text(stringResource(R.string.nav_backup)) },
                    modifier = Modifier.testTag("nav_tab_backup")
                )
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .background(MaterialTheme.colorScheme.background)
                .padding(innerPadding)
        ) {
            SimpleTopHeader(
                selectedTab = selectedTab,
                companyName = config.companyName,
                syncUiState = syncUiState,
                biometricLockEnabled = biometricLockEnabled,
                onTapSyncStatus = { selectedTab = 3 },
                onLockNow = onLockNow
            )

            when (selectedTab) {
                0 -> OverviewHomeTab(
                    config = config,
                    payslips = payslips,
                    attendanceDays = attendanceDays,
                    salaryRevisions = salaryRevisions,
                    bdHolidays = bdHolidays,
                    autoSyncBdHolidays = autoSyncBdHolidays,
                    onOpenCalendar = { selectedTab = 1 },
                    onOpenLogPayslip = { showAddPayslipDialog = true },
                    onDeletePayslip = { id -> viewModel.deletePayslip(id) },
                    modifier = Modifier.weight(1f)
                )
                1 -> CalendarTab(
                    config = config,
                    salaryRevisions = salaryRevisions,
                    attendanceDays = attendanceDays,
                    bdHolidays = bdHolidays,
                    autoSyncBdHolidays = autoSyncBdHolidays,
                    holidaySyncStatus = holidaySyncStatus,
                    onEnsureYearHolidaysSynced = { year -> viewModel.ensureHolidaysSyncedForYear(year) },
                    onSaveDay = { day -> viewModel.saveAttendanceDay(day) },
                    onSaveCycleAsPayslip = { cycle, breakdown, work, abs, late, off, hol, coff, ot ->
                        viewModel.saveCycleAsPayslip(
                            cycle = cycle,
                            breakdown = breakdown,
                            workingDays = work,
                            absentDays = abs,
                            lateDays = late,
                            weeklyOffDays = off,
                            holidayDays = hol,
                            cOffDays = coff,
                            otHours = ot
                        )
                    },
                    modifier = Modifier.weight(1f)
                )
                2 -> ConfigTab(
                    config = config,
                    salaryRevisions = salaryRevisions,
                    biometricLockEnabled = biometricLockEnabled,
                    biometricAvailability = biometricAvailability,
                    onToggleBiometricLock = onToggleBiometricLock,
                    onOpenBiometricSettings = onOpenBiometricSettings,
                    autoSyncBdHolidays = autoSyncBdHolidays,
                    holidaySyncStatus = holidaySyncStatus,
                    updateState = updateState,
                    onToggleAutoSyncBdHolidays = { enabled -> viewModel.setAutoSyncBdHolidays(enabled) },
                    onForceSyncHolidays = {
                        val currentYear = Calendar.getInstance().get(Calendar.YEAR)
                        viewModel.ensureHolidaysSyncedForYear(currentYear, forceRefresh = true)
                    },
                    onCheckForUpdateNow = {
                        viewModel.checkForGitHubUpdate(
                            context = context,
                            userInitiated = true
                        )
                    },
                    onOpenUpdateDialog = { viewModel.reopenUpdateDialog() },
                    onSaveConfig = { updated -> viewModel.saveConfig(updated) },
                    onScheduleSalaryChange = { y, m, basic, rent, med, other, otDiv, customOt, trans, food, note ->
                        viewModel.scheduleSalaryChange(
                            year = y,
                            month1Based = m,
                            basicSalary = basic,
                            houseRent = rent,
                            medicalAllowance = med,
                            otherFixedAllowance = other,
                            otDivisor = otDiv,
                            customOtRate = customOt,
                            transportRate = trans,
                            foodRate = food,
                            note = note
                        )
                    },
                    onDeleteSalaryRevision = { monthOrder -> viewModel.deleteSalaryRevision(monthOrder) },
                    onApplyPreset = { preset -> viewModel.applyPreset(preset) },
                    onClearAllRecords = { viewModel.clearAllLocalRecords() },
                    modifier = Modifier.weight(1f)
                )
                3 -> BackupRestoreTab(
                    config = config,
                    isSignedIn = isSignedIn,
                    syncUiState = syncUiState,
                    localPayslipCount = payslips.size,
                    localAttendanceCount = attendanceDays.size,
                    cloudConfigState = cloudConfigState,
                    cloudPayslipsState = cloudPayslipsState,
                    cloudAttendanceState = cloudAttendanceState,
                    backupStatusMessage = backupStatusMessage,
                    onAuthSuccess = onAuthSuccess,
                    onBackupNow = { viewModel.backupToCloud() },
                    onRestoreNow = { viewModel.restoreFromCloud() },
                    onSignedOut = onSignedOut,
                    modifier = Modifier.weight(1f)
                )
            }
        }
    }

    if (showAddPayslipDialog) {
        LogPayslipDialog(
            config = config,
            salaryRevisions = salaryRevisions,
            onDismiss = { showAddPayslipDialog = false },
            onSave = { year, month1Based, slipNo, workDays, absDays, lateDays, offDays, holDays, cOffDays, otHrs, note ->
                viewModel.addOrUpdateMonthlyPayslip(
                    year = year,
                    month1Based = month1Based,
                    slipNumber = slipNo,
                    workingDays = workDays,
                    absentDays = absDays,
                    lateDays = lateDays,
                    weeklyOffDays = offDays,
                    holidayDays = holDays,
                    cOffDays = cOffDays,
                    otHours = otHrs,
                    note = note
                )
                showAddPayslipDialog = false
            }
        )
    }

    if (showUpdateDialog) {
        UpdateAvailableDialog(
            updateState = updateState,
            onDownloadAndInstall = { release ->
                viewModel.startApkDownloadAndInstall(context, release)
            },
            onInstallDownloadedApk = {
                viewModel.triggerPendingApkInstall(context)
            },
            onRetryCheck = {
                viewModel.checkForGitHubUpdate(context = context, userInitiated = true)
            },
            onDismiss = { viewModel.dismissUpdateDialog() }
        )
    }
}

@Composable
private fun SimpleTopHeader(
    selectedTab: Int,
    companyName: String,
    syncUiState: SyncUiState,
    biometricLockEnabled: Boolean,
    onTapSyncStatus: () -> Unit,
    onLockNow: () -> Unit
) {
    val title = when (selectedTab) {
        1 -> "Calendar"
        2 -> "Settings"
        3 -> "Cloud Sync"
        else -> companyName.ifBlank { "PayTrack" }
    }

    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 18.dp, vertical = 10.dp)
            .testTag("simple_top_header"),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = title,
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
            color = MaterialTheme.colorScheme.onBackground,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.weight(1f)
        )

        if (selectedTab == 0) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                val (icon, label) = when (syncUiState) {
                    is SyncUiState.Synced -> Icons.Default.CloudDone to "Synced"
                    is SyncUiState.Syncing -> Icons.Default.CloudSync to "Syncing"
                    is SyncUiState.PendingSync -> Icons.Default.CloudSync to "Queued"
                    is SyncUiState.OfflineCached -> Icons.Default.CloudOff to "Offline"
                    is SyncUiState.LocalOnly -> Icons.Default.CloudOff to "Offline"
                }
                Surface(
                    color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.65f),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier
                        .clickable { onTapSyncStatus() }
                        .testTag("top_sync_status_chip")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = icon,
                            contentDescription = label,
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(14.dp)
                        )
                        Text(
                            text = label,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                if (biometricLockEnabled) {
                    IconButton(
                        onClick = onLockNow,
                        modifier = Modifier.testTag("top_lock_now_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Lock,
                            contentDescription = "Lock App Now",
                            tint = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OverviewHomeTab(
    config: PayrollConfigEntity,
    payslips: List<PayslipEntity>,
    attendanceDays: List<AttendanceDayEntity>,
    salaryRevisions: List<SalaryRevisionEntity>,
    bdHolidays: Map<String, GovtHoliday>,
    autoSyncBdHolidays: Boolean,
    onOpenCalendar: () -> Unit,
    onOpenLogPayslip: () -> Unit,
    onDeletePayslip: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    var showBreakdownSheet by rememberSaveable { mutableStateOf(false) }

    // Resolve current month net pay: prefer saved payslip for current month, otherwise live Room estimate
    val currentMonthSummary = remember(
        config,
        payslips,
        attendanceDays,
        salaryRevisions,
        bdHolidays,
        autoSyncBdHolidays
    ) {
        val (curYear, curMonth) = PayCycleDateHelper.currentCycleForToday(config.cycleStartDay)
        val curCycle = PayCycleDateHelper.generateCycle(curYear, curMonth, config.cycleStartDay)
        val savedCurrent = payslips.firstOrNull { it.monthOrder == curCycle.monthOrder }

        if (savedCurrent != null) {
            val fixed = PayrollCalculator.round2(
                savedCurrent.basicSalary +
                    savedCurrent.houseRent +
                    savedCurrent.medicalAllowance +
                    savedCurrent.otherAllowance
            )
            val allowances = PayrollCalculator.round2(
                savedCurrent.printedTransportAllowance +
                    savedCurrent.printedFoodAllowance +
                    savedCurrent.attendanceBonus
            )
            CurrentMonthSummary(
                monthTitle = savedCurrent.monthTitleEn,
                netPay = savedCurrent.printedNetPayable,
                baseSalary = fixed,
                overtimePay = savedCurrent.printedOvertimeAmount,
                otHours = savedCurrent.otHours,
                allowancesAndBonus = allowances,
                totalDeductions = savedCurrent.totalDeductions,
                workingDays = savedCurrent.workingDays,
                isSavedPayslip = true
            )
        } else {
            val activeConfig = PayrollCalculator.effectiveConfigForMonth(config, salaryRevisions, curCycle.monthOrder)
            val dayMap = attendanceDays.associateBy { it.dateKey }
            val entries = curCycle.dates.map { dateKey ->
                dayMap[dateKey] ?: run {
                    val govtHol = if (autoSyncBdHolidays) bdHolidays[dateKey] else null
                    if (govtHol != null) {
                        AttendanceDayEntity(dateKey = dateKey, status = "HOLIDAY", otHours = 0.0, note = govtHol.name)
                    } else {
                        AttendanceDayEntity(
                            dateKey = dateKey,
                            status = PayCycleDateHelper.defaultStatusForDate(dateKey, activeConfig.weeklyOffDay),
                            otHours = 0.0,
                            note = ""
                        )
                    }
                }
            }
            val presentDays = entries.count { it.status == "PRESENT" || it.status == "LATE" }.toDouble()
            val lateDays = entries.count { it.status == "LATE" }.toDouble()
            val absentDays = entries.count { it.status == "BASIC_ABSENT" }.toDouble()
            val otHours = entries.sumOf { it.otHours }

            val breakdown = PayrollCalculator.calculateCyclePayroll(
                config = activeConfig,
                cycleCalendarDays = curCycle.dates.size,
                workingDays = presentDays,
                absentDays = absentDays,
                lateDays = lateDays,
                otHours = otHours
            )
            CurrentMonthSummary(
                monthTitle = curCycle.monthTitle,
                netPay = breakdown.netPayable,
                baseSalary = activeConfig.fixedGross,
                overtimePay = breakdown.otAmount,
                otHours = otHours,
                allowancesAndBonus = PayrollCalculator.round2(
                    breakdown.transportAmount + breakdown.foodAmount + breakdown.attendanceBonusEarned
                ),
                totalDeductions = breakdown.totalDeductions,
                workingDays = presentDays,
                isSavedPayslip = false
            )
        }
    }

    val symbol = config.currencySymbol

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 18.dp, vertical = 12.dp)
            .testTag("overview_home_container"),
        verticalArrangement = Arrangement.spacedBy(18.dp)
    ) {
        Spacer(modifier = Modifier.height(8.dp))

        // Prominent Hero Card: Current Month Net Pay ONLY
        Card(
            shape = RoundedCornerShape(28.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.16f)),
            elevation = CardDefaults.cardElevation(defaultElevation = 2.dp),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("current_month_net_pay_card")
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(
                                MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.58f),
                                MaterialTheme.colorScheme.surface
                            )
                        )
                    )
                    .padding(horizontal = 24.dp, vertical = 28.dp)
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = currentMonthSummary.monthTitle,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )

                    Text(
                        text = "Net Pay",
                        style = MaterialTheme.typography.labelLarge,
                        color = MaterialTheme.colorScheme.primary
                    )

                    Text(
                        text = PayrollCalculator.formatCurrency(currentMonthSummary.netPay, symbol),
                        fontFamily = JetBrainsMono,
                        style = MaterialTheme.typography.displaySmall,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.onSurface,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.testTag("hero_net_pay_amount")
                    )

                    Surface(
                        color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.7f),
                        shape = RoundedCornerShape(20.dp)
                    ) {
                        Text(
                            text = if (currentMonthSummary.isSavedPayslip) "Saved payslip" else "Current estimate",
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp)
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))

                    Button(
                        onClick = { showBreakdownSheet = true },
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(50.dp)
                            .testTag("quick_view_breakdown_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.ReceiptLong,
                            contentDescription = "View Breakdown",
                            modifier = Modifier.size(18.dp)
                        )
                        Text(
                            text = "View Detailed Breakdown",
                            style = MaterialTheme.typography.labelLarge,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(start = 8.dp)
                        )
                    }
                }
            }
        }

        // Two simple, clear quick-access actions
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            QuickActionCard(
                title = "Calendar",
                subtitle = "Log hours & days",
                icon = Icons.Default.CalendarMonth,
                onClick = onOpenCalendar,
                modifier = Modifier
                    .weight(1f)
                    .testTag("quick_action_calendar")
            )
            QuickActionCard(
                title = "Log Payslip",
                subtitle = "Save a month",
                icon = Icons.Default.Add,
                onClick = onOpenLogPayslip,
                modifier = Modifier
                    .weight(1f)
                    .testTag("quick_action_log_payslip")
            )
        }

        if (payslips.isNotEmpty()) {
            FilledTonalButton(
                onClick = { showBreakdownSheet = true },
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(50.dp)
                    .testTag("quick_past_months_button")
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "History & Monthly Trend (${payslips.size} month${if (payslips.size == 1) "" else "s"})",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.Medium
                    )
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                        contentDescription = "Open History",
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }

    if (showBreakdownSheet) {
        val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
        ModalBottomSheet(
            onDismissRequest = { showBreakdownSheet = false },
            sheetState = sheetState,
            containerColor = MaterialTheme.colorScheme.background
        ) {
            DetailedBreakdownSheetContent(
                currentSummary = currentMonthSummary,
                payslips = payslips,
                currencySymbol = symbol,
                onDeletePayslip = onDeletePayslip
            )
        }
    }
}

@Composable
private fun QuickActionCard(
    title: String,
    subtitle: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(20.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.7f),
                shape = RoundedCornerShape(12.dp)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = title,
                    tint = MaterialTheme.colorScheme.primary,
                    modifier = Modifier
                        .padding(10.dp)
                        .size(20.dp)
                )
            }
            Column {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
    }
}

@Composable
private fun DetailedBreakdownSheetContent(
    currentSummary: CurrentMonthSummary,
    payslips: List<PayslipEntity>,
    currencySymbol: String,
    onDeletePayslip: (Int) -> Unit
) {
    var expandedSlipOrder by rememberSaveable { mutableIntStateOf(-1) }
    var slipToDelete by remember { mutableStateOf<PayslipEntity?>(null) }

    LazyColumn(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .testTag("detailed_breakdown_sheet_list"),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Text(
                text = "${currentSummary.monthTitle} Breakdown",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold
            )
        }

        item {
            Card(
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    SlipRow(
                        "Base Salary",
                        PayrollCalculator.formatCurrency(currentSummary.baseSalary, currencySymbol)
                    )
                    if (currentSummary.overtimePay > 0 || currentSummary.otHours > 0) {
                        SlipRow(
                            "Overtime (${trimZero(currentSummary.otHours)}h)",
                            PayrollCalculator.formatCurrency(currentSummary.overtimePay, currencySymbol)
                        )
                    }
                    if (currentSummary.allowancesAndBonus > 0) {
                        SlipRow(
                            "Allowances & Bonus",
                            PayrollCalculator.formatCurrency(currentSummary.allowancesAndBonus, currencySymbol)
                        )
                    }
                    if (currentSummary.totalDeductions > 0) {
                        SlipRow(
                            label = "Deductions",
                            value = "-${PayrollCalculator.formatCurrency(currentSummary.totalDeductions, currencySymbol)}",
                            muted = true
                        )
                    }
                    HorizontalDivider(modifier = Modifier.padding(vertical = 4.dp))
                    SlipRow(
                        label = "Net Pay",
                        value = PayrollCalculator.formatCurrency(currentSummary.netPay, currencySymbol),
                        bold = true
                    )
                }
            }
        }

        if (payslips.isNotEmpty()) {
            item {
                SalaryTrendLineChartCard(
                    payslips = payslips,
                    currencySymbol = currencySymbol
                )
            }

            item {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(top = 4.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Saved Months",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "${payslips.size} total",
                        fontFamily = JetBrainsMono,
                        style = MaterialTheme.typography.labelMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }

            items(payslips, key = { "${it.id}_${it.monthOrder}" }) { slip ->
                val isExpanded = expandedSlipOrder == slip.monthOrder
                PayslipItemCard(
                    slip = slip,
                    currencySymbol = currencySymbol,
                    isExpanded = isExpanded,
                    onToggleExpand = {
                        expandedSlipOrder = if (isExpanded) -1 else slip.monthOrder
                    },
                    onRequestDelete = { slipToDelete = slip }
                )
            }
        }

        item { Spacer(modifier = Modifier.height(28.dp)) }
    }

    slipToDelete?.let { target ->
        AlertDialog(
            onDismissRequest = { slipToDelete = null },
            title = { Text("Remove ${target.monthTitleEn}?") },
            text = { Text("Delete this payslip from your device and cloud sync?") },
            confirmButton = {
                TextButton(
                    onClick = {
                        onDeletePayslip(target.id)
                        slipToDelete = null
                    }
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { slipToDelete = null }) {
                    Text("Cancel")
                }
            }
        )
    }
}

@Composable
private fun PayslipItemCard(
    slip: PayslipEntity,
    currencySymbol: String,
    isExpanded: Boolean,
    onToggleExpand: () -> Unit,
    onRequestDelete: () -> Unit
) {
    val fixedSalary = PayrollCalculator.round2(
        slip.basicSalary + slip.houseRent + slip.medicalAllowance + slip.otherAllowance
    )
    val allowancesAndBonus = PayrollCalculator.round2(
        slip.printedTransportAllowance + slip.printedFoodAllowance + slip.attendanceBonus
    )

    Card(
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onToggleExpand() }
            .testTag("payslip_card_${slip.monthOrder}")
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = slip.monthTitleEn,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    val summaryLine = buildString {
                        append("${trimZero(slip.workingDays)}d work")
                        if (slip.otHours > 0) append(" • ${trimZero(slip.otHours)}h OT")
                        if (slip.basicAbsentDays > 0) append(" • ${trimZero(slip.basicAbsentDays)}d abs")
                    }
                    Text(
                        text = summaryLine,
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = PayrollCalculator.formatCurrency(slip.printedNetPayable, currencySymbol),
                        fontFamily = JetBrainsMono,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary
                    )
                    Icon(
                        imageVector = if (isExpanded) Icons.Default.ExpandLess else Icons.Default.ExpandMore,
                        contentDescription = if (isExpanded) "Collapse" else "Expand",
                        tint = MaterialTheme.colorScheme.onSurfaceVariant,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            AnimatedVisibility(visible = isExpanded) {
                Column(modifier = Modifier.padding(top = 12.dp)) {
                    HorizontalDivider()
                    Spacer(modifier = Modifier.height(10.dp))

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "${slip.periodStart} – ${slip.periodEnd}",
                            fontFamily = JetBrainsMono,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        IconButton(
                            onClick = onRequestDelete,
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.DeleteOutline,
                                contentDescription = "Delete Payslip",
                                tint = MaterialTheme.colorScheme.onSurfaceVariant,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }

                    Spacer(modifier = Modifier.height(4.dp))
                    SlipRow("Base Salary", PayrollCalculator.formatCurrency(fixedSalary, currencySymbol))
                    if (slip.printedOvertimeAmount > 0 || slip.otHours > 0) {
                        SlipRow(
                            "Overtime (${trimZero(slip.otHours)}h)",
                            PayrollCalculator.formatCurrency(slip.printedOvertimeAmount, currencySymbol)
                        )
                    }
                    if (allowancesAndBonus > 0) {
                        SlipRow(
                            "Allowances & Bonus",
                            PayrollCalculator.formatCurrency(allowancesAndBonus, currencySymbol)
                        )
                    }
                    if (slip.totalDeductions > 0) {
                        SlipRow(
                            label = "Deductions",
                            value = "-${PayrollCalculator.formatCurrency(slip.totalDeductions, currencySymbol)}",
                            muted = true
                        )
                    }
                    Spacer(modifier = Modifier.height(6.dp))
                    HorizontalDivider()
                    Spacer(modifier = Modifier.height(6.dp))
                    SlipRow(
                        label = "Net Pay",
                        value = PayrollCalculator.formatCurrency(slip.printedNetPayable, currencySymbol),
                        bold = true
                    )
                }
            }
        }
    }
}

@Composable
private fun LogPayslipDialog(
    config: PayrollConfigEntity,
    salaryRevisions: List<SalaryRevisionEntity>,
    onDismiss: () -> Unit,
    onSave: (
        year: Int,
        month1Based: Int,
        slipNo: String,
        workDays: Double,
        absDays: Double,
        lateDays: Double,
        offDays: Double,
        holDays: Double,
        cOffDays: Double,
        otHrs: Double,
        note: String
    ) -> Unit
) {
    val (defaultYear, defaultMonth) = remember(config.cycleStartDay) {
        PayCycleDateHelper.currentCycleForToday(config.cycleStartDay)
    }
    var yearText by remember { mutableStateOf(defaultYear.toString()) }
    var monthText by remember { mutableStateOf(defaultMonth.toString()) }
    var workDaysText by remember { mutableStateOf("26") }
    var absentDaysText by remember { mutableStateOf("0") }
    var otHoursText by remember { mutableStateOf("0") }
    var noteText by remember { mutableStateOf("") }

    val parsedYear = (yearText.toIntOrNull() ?: defaultYear).coerceIn(2020, 2040)
    val parsedMonth = (monthText.toIntOrNull() ?: defaultMonth).coerceIn(1, 12)
    val cycle = remember(parsedYear, parsedMonth, config.cycleStartDay) {
        PayCycleDateHelper.generateCycle(parsedYear, parsedMonth, config.cycleStartDay)
    }
    val activeConfig = remember(config, salaryRevisions, cycle.monthOrder) {
        PayrollCalculator.effectiveConfigForMonth(config, salaryRevisions, cycle.monthOrder)
    }
    val preview = PayrollCalculator.calculateCyclePayroll(
        config = activeConfig,
        cycleCalendarDays = cycle.dates.size,
        workingDays = workDaysText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0,
        absentDays = absentDaysText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0,
        lateDays = 0.0,
        otHours = otHoursText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
    )

    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Column {
                Text("Log Payslip", fontWeight = FontWeight.Bold)
                Text(
                    text = cycle.monthTitle,
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        },
        text = {
            Column(
                modifier = Modifier.verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = yearText,
                        onValueChange = { yearText = it.filter { c -> c.isDigit() }.take(4) },
                        label = { Text("Year") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = monthText,
                        onValueChange = { monthText = it.filter { c -> c.isDigit() }.take(2) },
                        label = { Text("Month (1–12)") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = workDaysText,
                        onValueChange = { workDaysText = it },
                        label = { Text("Work Days") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = otHoursText,
                        onValueChange = { otHoursText = it },
                        label = { Text("OT Hours") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = absentDaysText,
                        onValueChange = { absentDaysText = it },
                        label = { Text("Absent Days") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f)
                    )
                    OutlinedTextField(
                        value = noteText,
                        onValueChange = { noteText = it },
                        label = { Text("Note") },
                        singleLine = true,
                        modifier = Modifier.weight(1.3f)
                    )
                }

                Surface(
                    color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        SlipRow(
                            "Estimated Net Pay",
                            PayrollCalculator.formatCurrency(preview.netPayable, activeConfig.currencySymbol),
                            bold = true
                        )
                        if (preview.totalDeductions > 0) {
                            SlipRow(
                                "Deductions",
                                "-${PayrollCalculator.formatCurrency(preview.totalDeductions, activeConfig.currencySymbol)}",
                                muted = true
                            )
                        }
                    }
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    val workDays = workDaysText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    val absDays = absentDaysText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0
                    val remainingOff = (cycle.dates.size - workDays - absDays).coerceAtLeast(0.0)
                    onSave(
                        parsedYear,
                        parsedMonth,
                        "PAY/${cycle.monthOrder}",
                        workDays,
                        absDays,
                        0.0,
                        remainingOff,
                        0.0,
                        0.0,
                        otHoursText.toDoubleOrNull()?.coerceAtLeast(0.0) ?: 0.0,
                        noteText.trim()
                    )
                },
                modifier = Modifier.testTag("dialog_save_payslip_button")
            ) {
                Text("Save")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) {
                Text("Cancel")
            }
        }
    )
}

@Composable
private fun SlipRow(
    label: String,
    value: String,
    bold: Boolean = false,
    muted: Boolean = false
) {
    val textColor = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .padding(vertical = 2.dp),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
            color = textColor,
            modifier = Modifier.weight(1f)
        )
        Text(
            text = value,
            fontFamily = JetBrainsMono,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium,
            color = textColor
        )
    }
}

private fun trimZero(v: Double): String = if (v % 1.0 == 0.0) v.toInt().toString() else v.toString()
