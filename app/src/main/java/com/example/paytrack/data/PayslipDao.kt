package com.example.paytrack.data

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface PayslipDao {
    @Query("SELECT * FROM payroll_config WHERE id = 1 LIMIT 1")
    fun observePayrollConfig(): Flow<PayrollConfigEntity?>

    @Query("SELECT * FROM payroll_config WHERE id = 1 LIMIT 1")
    suspend fun getPayrollConfigOnce(): PayrollConfigEntity?

    @Query("SELECT COUNT(*) FROM payroll_config")
    suspend fun countPayrollConfig(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPayrollConfig(config: PayrollConfigEntity)

    @Query("SELECT * FROM payslips ORDER BY monthOrder DESC")
    fun observeAllPayslips(): Flow<List<PayslipEntity>>

    @Query("SELECT * FROM payslips ORDER BY monthOrder DESC")
    suspend fun getAllPayslipsOnce(): List<PayslipEntity>

    @Query("SELECT * FROM payslips WHERE monthOrder = :monthOrder LIMIT 1")
    suspend fun getPayslipByMonthOrder(monthOrder: Int): PayslipEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPayslip(payslip: PayslipEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAll(payslips: List<PayslipEntity>)

    @Query("DELETE FROM payslips")
    suspend fun clearAllPayslips()

    @Query("DELETE FROM payslips WHERE id = :id")
    suspend fun deletePayslipById(id: Int)

    @Query("SELECT * FROM attendance_days ORDER BY dateKey ASC")
    fun observeAllAttendanceDays(): Flow<List<AttendanceDayEntity>>

    @Query("SELECT * FROM attendance_days ORDER BY dateKey ASC")
    suspend fun getAllAttendanceDaysOnce(): List<AttendanceDayEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAttendanceDay(day: AttendanceDayEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertAllAttendanceDays(days: List<AttendanceDayEntity>)

    @Query("DELETE FROM attendance_days")
    suspend fun clearAllAttendanceDays()

    @Query("SELECT * FROM transactions ORDER BY dateKey DESC, id DESC")
    fun observeAllTransactions(): Flow<List<TransactionEntity>>

    @Query("SELECT * FROM transactions ORDER BY dateKey DESC, id DESC")
    suspend fun getAllTransactionsOnce(): List<TransactionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTransaction(transaction: TransactionEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertAllTransactions(transactions: List<TransactionEntity>)

    @Query("DELETE FROM transactions WHERE id = :id")
    suspend fun deleteTransactionById(id: Int)

    @Query("DELETE FROM transactions")
    suspend fun clearAllTransactions()

    @Query("SELECT * FROM payslips WHERE id = :id LIMIT 1")
    suspend fun getPayslipById(id: Int): PayslipEntity?

    @Query("SELECT * FROM salary_revisions ORDER BY effectiveMonthOrder ASC")
    fun observeAllSalaryRevisions(): Flow<List<SalaryRevisionEntity>>

    @Query("SELECT * FROM salary_revisions ORDER BY effectiveMonthOrder ASC")
    suspend fun getAllSalaryRevisionsOnce(): List<SalaryRevisionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSalaryRevision(revision: SalaryRevisionEntity)

    @Query("DELETE FROM salary_revisions WHERE effectiveMonthOrder = :monthOrder")
    suspend fun deleteSalaryRevision(monthOrder: Int)

    @Query("DELETE FROM salary_revisions")
    suspend fun clearAllSalaryRevisions()

    @Query("SELECT * FROM sync_metadata WHERE id = 1 LIMIT 1")
    fun observeSyncMetadata(): Flow<SyncMetadataEntity?>

    @Query("SELECT * FROM sync_metadata WHERE id = 1 LIMIT 1")
    suspend fun getSyncMetadataOnce(): SyncMetadataEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSyncMetadata(metadata: SyncMetadataEntity)

    @Query("SELECT * FROM pending_deleted_payslips")
    suspend fun getPendingDeletedPayslipsOnce(): List<PendingDeletedPayslipEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertPendingDeletedPayslip(item: PendingDeletedPayslipEntity)

    @Query("DELETE FROM pending_deleted_payslips WHERE monthOrder = :monthOrder")
    suspend fun removePendingDeletedPayslip(monthOrder: Int)

    @Query("DELETE FROM pending_deleted_payslips")
    suspend fun clearPendingDeletedPayslips()
}
