package com.example.paytrack.data

import android.util.Log
import androidx.annotation.Keep
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp
import kotlinx.coroutines.CancellationException
import org.json.JSONArray
import org.json.JSONObject

@Keep
@IgnoreExtraProperties
data class CloudPayrollConfig(
    @DocumentId val id: String = "",
    val userId: String = "",
    val companyName: String = "",
    val employeeName: String = "",
    val employeeId: String = "",
    val designation: String = "",
    val currencySymbol: String = "৳",
    val basicSalary: Double = 0.0,
    val houseRent: Double = 0.0,
    val medicalAllowance: Double = 0.0,
    val otherAllowance: Double = 0.0,
    val attendanceBonus: Double = 0.0,
    val otRate: Double = 0.0,
    val otDivisor: Double = 104.0,
    val transportRate: Double = 0.0,
    val foodRate: Double = 0.0,
    val allowanceMode: String = "DAILY|DAILY",
    val cycleStartDay: Long = 1L,
    val weeklyOffDay: String = "FRIDAY",
    val absentRule: String = "BASIC_CYCLE_DAYS",
    val taxPercent: Double = 0.0,
    val fixedDeduction: Double = 0.0,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CloudPayslip(
    @DocumentId val id: String = "",
    val userId: String = "",
    val slipNumber: String = "",
    val monthOrder: Long = 202609L,
    val monthLabel: String = "",
    val periodStart: String = "",
    val periodEnd: String = "",
    val cycleCalendarDays: Long = 30L,
    val workingDays: Double = 0.0,
    val basicAbsentDays: Double = 0.0,
    val fridayDays: Double = 0.0,
    val holidayDays: Double = 0.0,
    val cOffDays: Double = 0.0,
    val otHours: Double = 0.0,
    val grossEarnings: Double = 0.0,
    val absentDeduction: Double = 0.0,
    val netPayable: Double = 0.0,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CloudAttendanceDay(
    @DocumentId val id: String = "",
    val userId: String = "",
    val dateKey: String = "",
    val status: String = "PRESENT",
    val otHours: Double = 0.0,
    val note: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class CloudTransaction(
    @DocumentId val id: String = "",
    val userId: String = "",
    val merchant: String = "",
    val amount: Double = 0.0,
    val category: String = "Other",
    val dateKey: String = "",
    val suggestedByAi: Boolean = false,
    val note: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

enum class OperationType(val value: String) {
    CREATE("create"),
    UPDATE("update"),
    DELETE("delete"),
    LIST("list"),
    GET("get"),
    WRITE("write"),
}

fun handleFirestoreError(
    exception: Throwable,
    operationType: OperationType,
    path: String?
): String {
    val causes = generateSequence(exception) { it.cause }
    val rootError = causes.firstOrNull { it is FirebaseFirestoreException }
        ?: causes.firstOrNull { it !is CancellationException }
        ?: exception

    val auth = FirebaseAuth.getInstance()
    val currentUser = auth.currentUser

    val providerInfoList = currentUser?.providerData?.map { provider ->
        JSONObject().apply {
            put("providerId", provider.providerId)
            put("email", provider.email)
        }
    } ?: emptyList()

    val authInfoJson = JSONObject().apply {
        put("userId", currentUser?.uid)
        put("email", currentUser?.email)
        put("emailVerified", currentUser?.isEmailVerified)
        put("tenantId", currentUser?.tenantId)
        put("providerInfo", JSONArray(providerInfoList))
    }

    val errorInfoJson = JSONObject().apply {
        put("error", rootError.message ?: rootError.toString())
        put("operationType", operationType.value)
        put("path", path)
        put("authInfo", authInfoJson)
    }

    val jsonString = errorInfoJson.toString()
    Log.e("FirestoreError", "Firestore Error: $jsonString")
    return jsonString
}
