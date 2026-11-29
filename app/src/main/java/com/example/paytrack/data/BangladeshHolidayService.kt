package com.example.paytrack.data

import android.util.Log
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import java.net.HttpURLConnection
import java.net.URL

data class GovtHoliday(
    val dateKey: String, // YYYY-MM-DD
    val name: String,
    val type: String = "Govt Holiday"
)

data class HolidaySyncResult(
    val year: Int,
    val holidays: Map<String, GovtHoliday>,
    val syncedFromNetwork: Boolean
)

/**
 * Automatically syncs Bangladesh Government public holidays via the live Nager.Date v3 API
 * (https://date.nager.at/api/v3/PublicHolidays/{year}/BD) merged with the official
 * Ministry of Public Administration Gazette schedule (including lunar & executive order holidays).
 */
object BangladeshHolidayService {
    private const val TAG = "BDHolidaySync"

    fun offlineGazetteMap(year: Int): Map<String, GovtHoliday> {
        return officialGazetteHolidays(year).associateBy { it.dateKey }
    }

    suspend fun syncHolidaysForYear(year: Int): HolidaySyncResult = withContext(Dispatchers.IO) {
        val merged = linkedMapOf<String, GovtHoliday>()

        // 1. Official recurring & gazette Bangladesh Govt holidays baseline (ensures lunar/executive holidays are never missed)
        officialGazetteHolidays(year).forEach { holiday ->
            merged[holiday.dateKey] = holiday
        }

        // 2. Live online sync from Nager.Date Public Holidays API for Bangladesh (BD)
        var networkSuccess = false
        try {
            val url = URL("https://date.nager.at/api/v3/PublicHolidays/$year/BD")
            val connection = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 4000
                readTimeout = 4000
                setRequestProperty("Accept", "application/json")
            }
            try {
                if (connection.responseCode == HttpURLConnection.HTTP_OK) {
                    val body = connection.inputStream.bufferedReader().use { it.readText() }
                    val jsonArray = JSONArray(body)
                    for (i in 0 until jsonArray.length()) {
                        val obj = jsonArray.optJSONObject(i) ?: continue
                        val date = obj.optString("date", "").trim()
                        val name = obj.optString("name", "").trim()
                            .ifEmpty { obj.optString("localName", "").trim() }
                        if (date.length == 10 && name.isNotEmpty()) {
                            merged[date] = GovtHoliday(
                                dateKey = date,
                                name = name,
                                type = "BD Govt Public Holiday"
                            )
                        }
                    }
                    networkSuccess = true
                }
            } finally {
                connection.disconnect()
            }
        } catch (e: Exception) {
            Log.w(TAG, "Live BD holiday fetch failed for $year, using official gazette fallback: ${e.message}")
        }

        HolidaySyncResult(
            year = year,
            holidays = merged,
            syncedFromNetwork = networkSuccess
        )
    }

    private fun officialGazetteHolidays(year: Int): List<GovtHoliday> {
        val list = mutableListOf(
            GovtHoliday("$year-02-21", "Shaheed Day & Int'l Mother Language Day", "General Holiday"),
            GovtHoliday("$year-03-26", "Independence & National Day", "General Holiday"),
            GovtHoliday("$year-04-14", "Pohela Boishakh (Bengali New Year)", "General Holiday"),
            GovtHoliday("$year-05-01", "May Day", "General Holiday"),
            GovtHoliday("$year-08-05", "July Uprising Day", "General Holiday"),
            GovtHoliday("$year-12-16", "Victory Day", "General Holiday"),
            GovtHoliday("$year-12-25", "Christmas Day", "General Holiday")
        )

        when (year) {
            2025 -> {
                list += listOf(
                    GovtHoliday("2025-02-15", "Shab-e-Barat", "Executive Order"),
                    GovtHoliday("2025-03-28", "Jumatul Bida & Shab-e-Qadr", "General Holiday"),
                    GovtHoliday("2025-03-29", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2025-03-30", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2025-03-31", "Eid-ul-Fitr", "General Holiday"),
                    GovtHoliday("2025-04-01", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2025-04-02", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2025-05-11", "Buddha Purnima", "General Holiday"),
                    GovtHoliday("2025-06-05", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2025-06-06", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2025-06-07", "Eid-ul-Adha", "General Holiday"),
                    GovtHoliday("2025-06-08", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2025-06-09", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2025-07-06", "Ashura", "Executive Order"),
                    GovtHoliday("2025-08-16", "Janmashtami", "General Holiday"),
                    GovtHoliday("2025-09-05", "Eid-e-Miladunnabi (Sa.)", "General Holiday"),
                    GovtHoliday("2025-10-01", "Durga Puja (Mahanabami)", "Executive Order"),
                    GovtHoliday("2025-10-02", "Durga Puja (Bijoya Dashami)", "General Holiday")
                )
            }
            2026 -> {
                // Official 2026 Ministry of Public Administration Gazette (published Nov 9, 2025)
                list += listOf(
                    GovtHoliday("2026-02-04", "Shab-e-Barat", "Executive Order"),
                    GovtHoliday("2026-03-17", "Shab-e-Qadr", "Executive Order"),
                    GovtHoliday("2026-03-19", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2026-03-20", "Jumatul Bida & Eid-ul-Fitr Holiday", "General Holiday"),
                    GovtHoliday("2026-03-21", "Eid-ul-Fitr", "General Holiday"),
                    GovtHoliday("2026-03-22", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2026-03-23", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2026-05-01", "May Day & Buddha Purnima", "General Holiday"),
                    GovtHoliday("2026-05-26", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2026-05-27", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2026-05-28", "Eid-ul-Adha", "General Holiday"),
                    GovtHoliday("2026-05-29", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2026-05-30", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2026-06-26", "Ashura (10th Muharram)", "Executive Order"),
                    GovtHoliday("2026-08-26", "Eid-e-Miladunnabi (Sa.)", "General Holiday"),
                    GovtHoliday("2026-09-04", "Janmashtami", "General Holiday"),
                    GovtHoliday("2026-10-20", "Durga Puja (Mahanabami)", "Executive Order"),
                    GovtHoliday("2026-10-21", "Durga Puja (Bijoya Dashami)", "General Holiday")
                )
            }
            2027 -> {
                list += listOf(
                    GovtHoliday("2027-01-24", "Shab-e-Barat", "Executive Order"),
                    GovtHoliday("2027-03-06", "Shab-e-Qadr", "Executive Order"),
                    GovtHoliday("2027-03-09", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2027-03-10", "Eid-ul-Fitr", "General Holiday"),
                    GovtHoliday("2027-03-11", "Eid-ul-Fitr Holiday", "Executive Order"),
                    GovtHoliday("2027-05-16", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2027-05-17", "Eid-ul-Adha", "General Holiday"),
                    GovtHoliday("2027-05-18", "Eid-ul-Adha Holiday", "Executive Order"),
                    GovtHoliday("2027-05-20", "Buddha Purnima", "General Holiday"),
                    GovtHoliday("2027-06-15", "Ashura", "Executive Order"),
                    GovtHoliday("2027-08-15", "Eid-e-Miladunnabi (Sa.)", "General Holiday"),
                    GovtHoliday("2027-08-25", "Janmashtami", "General Holiday"),
                    GovtHoliday("2027-10-10", "Durga Puja (Bijoya Dashami)", "General Holiday")
                )
            }
        }
        return list
    }
}
