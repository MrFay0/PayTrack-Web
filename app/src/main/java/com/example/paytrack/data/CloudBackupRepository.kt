package com.example.paytrack.data

import android.content.Context
import com.example.paytrack.R
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class CloudBackupRepository(private val db: FirebaseFirestore) {

    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private val auth = Firebase.auth

    private fun requireUserId(): String {
        return auth.currentUser?.uid
            ?: throw IllegalStateException("User must be signed in with Google before accessing Firestore.")
    }

    fun observeCloudConfig(userId: String): Flow<CloudPayrollConfig?> = flow {
        val uid = requireUserId()
        check(uid == userId) { "Authenticated user mismatch" }
        val path = "users/$uid/config/default"
        emitAll(
            db.collection("users").document(uid).collection("config").document("default")
                .snapshots()
                .map { snapshot ->
                    if (snapshot.exists()) {
                        snapshot.toObject(
                            CloudPayrollConfig::class.java,
                            DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                        )
                    } else {
                        null
                    }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    fun observeCloudPayslips(userId: String): Flow<List<CloudPayslip>> = flow {
        val uid = requireUserId()
        check(uid == userId) { "Authenticated user mismatch" }
        val path = "users/$uid/payslips"
        emitAll(
            db.collection("users").document(uid).collection("payslips")
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        CloudPayslip::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.monthOrder }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeCloudAttendanceDays(userId: String): Flow<List<CloudAttendanceDay>> = flow {
        val uid = requireUserId()
        check(uid == userId) { "Authenticated user mismatch" }
        val path = "users/$uid/attendance_days"
        emitAll(
            db.collection("users").document(uid).collection("attendance_days")
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        CloudAttendanceDay::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedBy { it.dateKey }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun backupConfigToCloud(
        userId: String,
        config: PayrollConfigEntity
    ): Result<Unit> {
        var docPath = "users/$userId/config/default"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            val docRef = db.collection("users").document(uid)
                .collection("config").document("default")
            docPath = docRef.path

            val safeWeeklyOff = if (config.weeklyOffDay in setOf("FRIDAY", "SATURDAY", "SUNDAY")) {
                config.weeklyOffDay
            } else {
                "FRIDAY"
            }
            val safeAbsentRule = if (config.absentRule in setOf("BASIC_CYCLE_DAYS", "BASIC_30_DAYS", "GROSS_CYCLE_DAYS", "GROSS_30_DAYS")) {
                config.absentRule
            } else {
                "BASIC_CYCLE_DAYS"
            }
            val safeCurrency = config.currencySymbol.trim().ifEmpty { "৳" }.take(8)
            val existingSnap = docRef.get().await()

            val commonFields = mapOf(
                "companyName" to config.companyName.take(100),
                "employeeName" to config.employeeName.take(100),
                "employeeId" to config.employeeId.take(60),
                "designation" to config.designation.take(100),
                "currencySymbol" to safeCurrency,
                "basicSalary" to config.basicSalary.coerceAtLeast(0.0),
                "houseRent" to config.houseRent.coerceAtLeast(0.0),
                "medicalAllowance" to config.medicalAllowance.coerceAtLeast(0.0),
                "otherAllowance" to config.otherFixedAllowance.coerceAtLeast(0.0),
                "attendanceBonus" to config.attendanceBonus.coerceAtLeast(0.0),
                "otRate" to config.customOtRate.coerceAtLeast(0.0),
                "otDivisor" to config.otDivisor.coerceAtLeast(0.0),
                "transportRate" to config.transportRate.coerceAtLeast(0.0),
                "foodRate" to config.foodRate.coerceAtLeast(0.0),
                "allowanceMode" to config.allowanceModePacked,
                "cycleStartDay" to config.cycleStartDay.coerceIn(1, 28).toLong(),
                "weeklyOffDay" to safeWeeklyOff,
                "absentRule" to safeAbsentRule,
                "taxPercent" to config.taxPercent.coerceIn(0.0, 60.0),
                "fixedDeduction" to config.fixedDeduction.coerceAtLeast(0.0),
                "updatedAt" to FieldValue.serverTimestamp()
            )

            if (existingSnap.exists()) {
                docRef.update(commonFields).await()
            } else {
                val createPayload = commonFields + mapOf(
                    "userId" to uid,
                    "createdAt" to FieldValue.serverTimestamp()
                )
                docRef.set(createPayload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun backupPayslipsToCloud(
        userId: String,
        payslips: List<PayslipEntity>
    ): Result<Int> {
        var docPath = "users/$userId/payslips"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            var count = 0
            for (slip in payslips) {
                val safeDocId = "slip_${slip.monthOrder}".replace(Regex("[^a-zA-Z0-9_\\-]"), "_")
                val docRef = db.collection("users").document(uid)
                    .collection("payslips").document(safeDocId)
                docPath = docRef.path
                val existingSnap = docRef.get().await()
                if (existingSnap.exists()) {
                    val updatePayload = mapOf(
                        "slipNumber" to slip.slipNumber.take(60).ifBlank { "SLIP-${slip.monthOrder}" },
                        "monthOrder" to slip.monthOrder.toLong(),
                        "monthLabel" to slip.monthTitleEn.take(60),
                        "periodStart" to slip.periodStart.take(30),
                        "periodEnd" to slip.periodEnd.take(30),
                        "cycleCalendarDays" to slip.cycleCalendarDays.coerceIn(28, 31).toLong(),
                        "workingDays" to slip.workingDays.coerceAtLeast(0.0),
                        "basicAbsentDays" to slip.basicAbsentDays.coerceAtLeast(0.0),
                        "fridayDays" to slip.fridayDays.coerceAtLeast(0.0),
                        "holidayDays" to slip.holidayDays.coerceAtLeast(0.0),
                        "cOffDays" to slip.cOffDays.coerceAtLeast(0.0),
                        "otHours" to slip.otHours.coerceAtLeast(0.0),
                        "grossEarnings" to slip.printedGrossEarnings.coerceAtLeast(0.0),
                        "absentDeduction" to slip.totalDeductions.coerceAtLeast(0.0),
                        "netPayable" to slip.printedNetPayable.coerceAtLeast(0.0),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.update(updatePayload).await()
                } else {
                    val createPayload = mapOf(
                        "userId" to uid,
                        "slipNumber" to slip.slipNumber.take(60).ifBlank { "SLIP-${slip.monthOrder}" },
                        "monthOrder" to slip.monthOrder.toLong(),
                        "monthLabel" to slip.monthTitleEn.take(60),
                        "periodStart" to slip.periodStart.take(30),
                        "periodEnd" to slip.periodEnd.take(30),
                        "cycleCalendarDays" to slip.cycleCalendarDays.coerceIn(28, 31).toLong(),
                        "workingDays" to slip.workingDays.coerceAtLeast(0.0),
                        "basicAbsentDays" to slip.basicAbsentDays.coerceAtLeast(0.0),
                        "fridayDays" to slip.fridayDays.coerceAtLeast(0.0),
                        "holidayDays" to slip.holidayDays.coerceAtLeast(0.0),
                        "cOffDays" to slip.cOffDays.coerceAtLeast(0.0),
                        "otHours" to slip.otHours.coerceAtLeast(0.0),
                        "grossEarnings" to slip.printedGrossEarnings.coerceAtLeast(0.0),
                        "absentDeduction" to slip.totalDeductions.coerceAtLeast(0.0),
                        "netPayable" to slip.printedNetPayable.coerceAtLeast(0.0),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.set(createPayload).await()
                }
                count++
            }
            Result.success(count)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun backupAttendanceDaysToCloud(
        userId: String,
        days: List<AttendanceDayEntity>
    ): Result<Int> {
        var docPath = "users/$userId/attendance_days"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            var count = 0
            val allowedStatuses = setOf("PRESENT", "FRIDAY", "HOLIDAY", "COFF", "BASIC_ABSENT", "LATE")
            for (day in days) {
                val safeDocId = "day_${day.dateKey}".replace(Regex("[^a-zA-Z0-9_\\-]"), "_")
                val docRef = db.collection("users").document(uid)
                    .collection("attendance_days").document(safeDocId)
                docPath = docRef.path
                val safeStatus = if (day.status in allowedStatuses) day.status else "PRESENT"
                val existingSnap = docRef.get().await()
                if (existingSnap.exists()) {
                    val updatePayload = mapOf(
                        "status" to safeStatus,
                        "otHours" to day.otHours.coerceIn(0.0, 24.0),
                        "note" to day.note.take(300),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.update(updatePayload).await()
                } else {
                    val createPayload = mapOf(
                        "userId" to uid,
                        "dateKey" to day.dateKey.take(20),
                        "status" to safeStatus,
                        "otHours" to day.otHours.coerceIn(0.0, 24.0),
                        "note" to day.note.take(300),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.set(createPayload).await()
                }
                count++
            }
            Result.success(count)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    fun observeCloudTransactions(userId: String): Flow<List<CloudTransaction>> = flow {
        val uid = requireUserId()
        check(uid == userId) { "Authenticated user mismatch" }
        val path = "users/$uid/transactions"
        emitAll(
            db.collection("users").document(uid).collection("transactions")
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        CloudTransaction::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.dateKey }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == uid) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun backupTransactionsToCloud(
        userId: String,
        transactions: List<TransactionEntity>
    ): Result<Int> {
        var docPath = "users/$userId/transactions"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            var count = 0
            for (tx in transactions) {
                val safeDocId = "tx_${tx.id}_${tx.dateKey}".replace(Regex("[^a-zA-Z0-9_\\-]"), "_")
                val docRef = db.collection("users").document(uid)
                    .collection("transactions").document(safeDocId)
                docPath = docRef.path
                val existingSnap = docRef.get().await()
                val safeMerchant = tx.merchant.trim().ifBlank { "Transaction" }.take(140)
                val safeCategory = tx.category.trim().ifBlank { "Other" }.take(50)
                if (existingSnap.exists()) {
                    val updatePayload = mapOf(
                        "merchant" to safeMerchant,
                        "amount" to tx.amount.coerceAtLeast(0.0),
                        "category" to safeCategory,
                        "dateKey" to tx.dateKey.take(20),
                        "suggestedByAi" to tx.suggestedByAi,
                        "note" to tx.note.take(300),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.update(updatePayload).await()
                } else {
                    val createPayload = mapOf(
                        "userId" to uid,
                        "merchant" to safeMerchant,
                        "amount" to tx.amount.coerceAtLeast(0.0),
                        "category" to safeCategory,
                        "dateKey" to tx.dateKey.take(20),
                        "suggestedByAi" to tx.suggestedByAi,
                        "note" to tx.note.take(300),
                        "createdAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                    docRef.set(createPayload).await()
                }
                count++
            }
            Result.success(count)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deletePayslipFromCloud(
        userId: String,
        monthOrder: Int
    ): Result<Unit> {
        val safeDocId = "slip_$monthOrder".replace(Regex("[^a-zA-Z0-9_\\-]"), "_")
        val docRef = db.collection("users").document(userId)
            .collection("payslips").document(safeDocId)
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            docRef.delete().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docRef.path)
            Result.failure(e)
        }
    }

    suspend fun fetchCloudSnapshotOnce(userId: String): Result<CloudCacheSnapshot> {
        val basePath = "users/$userId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Authenticated user mismatch" }
            val userDoc = db.collection("users").document(uid)

            val configSnap = userDoc.collection("config").document("default").get().await()
            val cloudConfig = if (configSnap.exists()) {
                configSnap.toObject(
                    CloudPayrollConfig::class.java,
                    DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                )
            } else {
                null
            }

            val payslipsSnap = userDoc.collection("payslips").get().await()
            val cloudPayslips = payslipsSnap.toObjects(
                CloudPayslip::class.java,
                DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
            ).sortedByDescending { it.monthOrder }

            val attendanceSnap = userDoc.collection("attendance_days").get().await()
            val cloudDays = attendanceSnap.toObjects(
                CloudAttendanceDay::class.java,
                DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
            ).sortedBy { it.dateKey }

            Result.success(
                CloudCacheSnapshot(
                    config = cloudConfig,
                    payslips = cloudPayslips,
                    attendanceDays = cloudDays
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.GET, basePath)
            Result.failure(e)
        }
    }
}

data class CloudCacheSnapshot(
    val config: CloudPayrollConfig?,
    val payslips: List<CloudPayslip>,
    val attendanceDays: List<CloudAttendanceDay>
)
