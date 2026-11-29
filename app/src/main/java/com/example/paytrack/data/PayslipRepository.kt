package com.example.paytrack.data

import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

class PayslipRepository(private val dao: PayslipDao) {
    val payrollConfig: Flow<PayrollConfigEntity> = dao.observePayrollConfig()
        .map { it ?: PayrollConfigEntity() }

    val allPayslips: Flow<List<PayslipEntity>> = dao.observeAllPayslips()
    val allAttendanceDays: Flow<List<AttendanceDayEntity>> = dao.observeAllAttendanceDays()
    val allTransactions: Flow<List<TransactionEntity>> = dao.observeAllTransactions()
    val allSalaryRevisions: Flow<List<SalaryRevisionEntity>> = dao.observeAllSalaryRevisions()
    val syncMetadata: Flow<SyncMetadataEntity> = dao.observeSyncMetadata()
        .map { it ?: SyncMetadataEntity() }

    suspend fun initializeIfFirstLaunch(defaultEmployeeName: String) {
        if (dao.countPayrollConfig() == 0) {
            val starterConfig = PayrollConfigEntity(
                employeeName = defaultEmployeeName
            )
            dao.upsertPayrollConfig(starterConfig)
        }
        if (dao.getSyncMetadataOnce() == null) {
            dao.upsertSyncMetadata(SyncMetadataEntity())
        }
    }

    suspend fun getSyncMetadataOnce(): SyncMetadataEntity {
        return dao.getSyncMetadataOnce() ?: SyncMetadataEntity()
    }

    suspend fun markPendingSync() {
        val current = getSyncMetadataOnce()
        dao.upsertSyncMetadata(current.copy(id = 1, hasPendingChanges = true))
    }

    suspend fun markSynced(userId: String) {
        dao.upsertSyncMetadata(
            SyncMetadataEntity(
                id = 1,
                hasPendingChanges = false,
                lastSyncedAtMillis = System.currentTimeMillis(),
                lastSyncedUserId = userId
            )
        )
    }

    suspend fun getPendingDeletedMonthOrdersOnce(): List<Int> {
        return dao.getPendingDeletedPayslipsOnce().map { it.monthOrder }
    }

    suspend fun clearPendingDeletedMonthOrder(monthOrder: Int) {
        dao.removePendingDeletedPayslip(monthOrder)
    }

    suspend fun getPayrollConfigOnce(): PayrollConfigEntity {
        return dao.getPayrollConfigOnce() ?: PayrollConfigEntity()
    }

    suspend fun savePayrollConfig(config: PayrollConfigEntity, markDirty: Boolean = true) {
        dao.upsertPayrollConfig(config.copy(id = 1))
        if (markDirty) markPendingSync()
    }

    suspend fun getAllPayslipsOnce(): List<PayslipEntity> = dao.getAllPayslipsOnce()

    suspend fun getAllAttendanceDaysOnce(): List<AttendanceDayEntity> = dao.getAllAttendanceDaysOnce()

    suspend fun getAllTransactionsOnce(): List<TransactionEntity> = dao.getAllTransactionsOnce()

    suspend fun upsertPayslipForMonth(payslip: PayslipEntity, markDirty: Boolean = true) {
        val existing = dao.getPayslipByMonthOrder(payslip.monthOrder)
        if (existing != null) {
            dao.insertPayslip(payslip.copy(id = existing.id))
        } else {
            dao.insertPayslip(payslip)
        }
        dao.removePendingDeletedPayslip(payslip.monthOrder)
        if (markDirty) markPendingSync()
    }

    suspend fun deletePayslip(id: Int): Int? {
        val existing = dao.getPayslipById(id)
        dao.deletePayslipById(id)
        if (existing != null) {
            dao.upsertPendingDeletedPayslip(PendingDeletedPayslipEntity(existing.monthOrder))
            markPendingSync()
        }
        return existing?.monthOrder
    }

    suspend fun insertTransaction(transaction: TransactionEntity) {
        dao.insertTransaction(transaction)
    }

    suspend fun deleteTransaction(id: Int) {
        dao.deleteTransactionById(id)
    }

    suspend fun getAllSalaryRevisionsOnce(): List<SalaryRevisionEntity> = dao.getAllSalaryRevisionsOnce()

    suspend fun upsertSalaryRevision(revision: SalaryRevisionEntity) {
        dao.upsertSalaryRevision(revision)
        markPendingSync()
    }

    suspend fun deleteSalaryRevision(monthOrder: Int) {
        dao.deleteSalaryRevision(monthOrder)
        markPendingSync()
    }

    suspend fun clearAllLocalRecords() {
        dao.clearAllPayslips()
        dao.clearAllAttendanceDays()
        dao.clearAllTransactions()
        dao.clearAllSalaryRevisions()
        dao.clearPendingDeletedPayslips()
    }

    suspend fun resetLocalCacheForAccount(defaultEmployeeName: String = "") {
        val currentLocal = dao.getPayrollConfigOnce()
        clearAllLocalRecords()
        dao.upsertPayrollConfig(
            PayrollConfigEntity(
                id = 1,
                employeeName = defaultEmployeeName,
                githubRepo = currentLocal?.githubRepo ?: com.example.paytrack.BuildConfig.GITHUB_RELEASE_REPO,
                autoCheckUpdates = currentLocal?.autoCheckUpdates ?: true
            )
        )
        dao.upsertSyncMetadata(SyncMetadataEntity(id = 1))
    }

    suspend fun restoreConfigFromCloud(cloud: CloudPayrollConfig) {
        val currentLocal = dao.getPayrollConfigOnce()
        val modeParts = cloud.allowanceMode.split("|")
        val tMode = modeParts.getOrNull(0)?.takeIf { it == "MONTHLY" || it == "DAILY" } ?: "DAILY"
        val fMode = modeParts.getOrNull(1)?.takeIf { it == "MONTHLY" || it == "DAILY" } ?: "DAILY"
        dao.upsertPayrollConfig(
            PayrollConfigEntity(
                id = 1,
                companyName = cloud.companyName,
                employeeName = cloud.employeeName,
                employeeId = cloud.employeeId,
                designation = cloud.designation,
                currencySymbol = cloud.currencySymbol.ifBlank { "৳" },
                basicSalary = cloud.basicSalary,
                houseRent = cloud.houseRent,
                medicalAllowance = cloud.medicalAllowance,
                otherFixedAllowance = cloud.otherAllowance,
                attendanceBonus = cloud.attendanceBonus,
                otDivisor = cloud.otDivisor,
                customOtRate = cloud.otRate,
                transportMode = tMode,
                transportRate = cloud.transportRate,
                foodMode = fMode,
                foodRate = cloud.foodRate,
                cycleStartDay = cloud.cycleStartDay.toInt().coerceIn(1, 28),
                weeklyOffDay = cloud.weeklyOffDay,
                absentRule = cloud.absentRule,
                taxPercent = cloud.taxPercent,
                fixedDeduction = cloud.fixedDeduction,
                githubRepo = currentLocal?.githubRepo ?: com.example.paytrack.BuildConfig.GITHUB_RELEASE_REPO,
                autoCheckUpdates = currentLocal?.autoCheckUpdates ?: true
            )
        )
    }

    suspend fun replacePayslipsFromCloud(cloudSlips: List<CloudPayslip>, activeConfig: PayrollConfigEntity) {
        if (cloudSlips.isEmpty()) return
        dao.clearAllPayslips()
        val entities = cloudSlips.map { cloud -> mapCloudPayslipToEntity(cloud, activeConfig) }
        dao.insertAll(entities)
    }

    /**
     * Merges remote cloud records into the local Room cache without discarding un-synced local edits.
     */
    suspend fun mergeCloudCacheIntoLocal(
        cloudConfig: CloudPayrollConfig?,
        cloudSlips: List<CloudPayslip>,
        cloudDays: List<CloudAttendanceDay>
    ) {
        if (cloudConfig != null) {
            restoreConfigFromCloud(cloudConfig)
        }
        val activeConfig = getPayrollConfigOnce()
        val pendingDeletes = getPendingDeletedMonthOrdersOnce().toSet()
        for (cloud in cloudSlips) {
            val order = cloud.monthOrder.toInt()
            if (order in pendingDeletes) continue
            val mapped = mapCloudPayslipToEntity(cloud, activeConfig)
            val existing = dao.getPayslipByMonthOrder(order)
            if (existing != null) {
                dao.insertPayslip(mapped.copy(id = existing.id))
            } else {
                dao.insertPayslip(mapped)
            }
        }
        if (cloudDays.isNotEmpty()) {
            replaceAttendanceFromCloud(cloudDays)
        }
    }

    private fun mapCloudPayslipToEntity(
        cloud: CloudPayslip,
        activeConfig: PayrollConfigEntity
    ): PayslipEntity {
        val otRate = activeConfig.effectiveOtRate
        val otAmt = PayrollCalculator.round2(cloud.otHours * otRate)
        val transAmt = if (activeConfig.transportMode == "MONTHLY") {
            activeConfig.transportRate
        } else {
            PayrollCalculator.round2(cloud.workingDays * activeConfig.transportRate)
        }
        val foodAmt = if (activeConfig.foodMode == "MONTHLY") {
            activeConfig.foodRate
        } else {
            PayrollCalculator.round2(cloud.workingDays * activeConfig.foodRate)
        }
        return PayslipEntity(
            slipNumber = cloud.slipNumber,
            monthOrder = cloud.monthOrder.toInt(),
            monthTitleEn = cloud.monthLabel,
            periodStart = cloud.periodStart,
            periodEnd = cloud.periodEnd,
            cycleCalendarDays = cloud.cycleCalendarDays.toInt(),
            workingDays = cloud.workingDays,
            totalAbsentDays = cloud.basicAbsentDays,
            basicAbsentDays = cloud.basicAbsentDays,
            lateDays = 0.0,
            fridayDays = cloud.fridayDays,
            holidayDays = cloud.holidayDays,
            cOffDays = cloud.cOffDays,
            adjustmentDays = 0.0,
            otHours = cloud.otHours,
            payableDays = cloud.workingDays + cloud.fridayDays + cloud.holidayDays + cloud.cOffDays,
            basicSalary = activeConfig.basicSalary,
            houseRent = activeConfig.houseRent,
            medicalAllowance = activeConfig.medicalAllowance,
            otRate = otRate,
            transportDailyRate = activeConfig.transportRate,
            foodDailyRate = activeConfig.foodRate,
            otherAllowance = activeConfig.otherFixedAllowance,
            attendanceBonus = 0.0,
            printedOvertimeAmount = otAmt,
            printedTransportAllowance = transAmt,
            printedFoodAllowance = foodAmt,
            printedGrossEarnings = cloud.grossEarnings,
            printedAbsentDeduction = cloud.absentDeduction,
            printedNetPayable = cloud.netPayable,
            absentRule = activeConfig.absentRule,
            verified = true,
            note = "Synced from Cloud"
        )
    }

    suspend fun replaceAttendanceFromCloud(cloudDays: List<CloudAttendanceDay>) {
        if (cloudDays.isEmpty()) return
        val entities = cloudDays.map {
            AttendanceDayEntity(
                dateKey = it.dateKey,
                status = it.status,
                otHours = it.otHours,
                note = it.note
            )
        }
        dao.upsertAllAttendanceDays(entities)
    }

    suspend fun replaceTransactionsFromCloud(cloudTxs: List<CloudTransaction>) {
        if (cloudTxs.isEmpty()) return
        dao.clearAllTransactions()
        val entities = cloudTxs.map {
            TransactionEntity(
                merchant = it.merchant,
                amount = it.amount,
                category = it.category,
                dateKey = it.dateKey,
                suggestedByAi = it.suggestedByAi,
                aiConfidence = if (it.suggestedByAi) 0.9 else 0.0,
                note = it.note
            )
        }
        dao.insertAllTransactions(entities)
    }

    suspend fun upsertAttendanceDay(day: AttendanceDayEntity, markDirty: Boolean = true) {
        dao.upsertAttendanceDay(day)
        if (markDirty) markPendingSync()
    }
}
