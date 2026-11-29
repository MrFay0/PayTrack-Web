package com.example.paytrack.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowLeft
import androidx.compose.material.icons.automirrored.filled.KeyboardArrowRight
import androidx.compose.material.icons.filled.BookmarkAdded
import androidx.compose.material.icons.filled.EventAvailable
import androidx.compose.material.icons.filled.Today
import androidx.compose.material.icons.filled.TrendingUp
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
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
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.example.paytrack.data.AttendanceDayEntity
import com.example.paytrack.data.CyclePayrollBreakdown
import com.example.paytrack.data.GovtHoliday
import com.example.paytrack.data.PayCycleDateHelper
import com.example.paytrack.data.PayCycleInfo
import com.example.paytrack.data.PayrollCalculator
import com.example.paytrack.data.PayrollConfigEntity
import com.example.paytrack.data.SalaryRevisionEntity
import com.example.paytrack.ui.theme.JetBrainsMono
import java.util.Calendar

@Composable
fun CalendarTab(
    config: PayrollConfigEntity,
    salaryRevisions: List<SalaryRevisionEntity>,
    attendanceDays: List<AttendanceDayEntity>,
    bdHolidays: Map<String, GovtHoliday>,
    autoSyncBdHolidays: Boolean,
    holidaySyncStatus: String,
    onEnsureYearHolidaysSynced: (Int) -> Unit,
    onSaveDay: (AttendanceDayEntity) -> Unit,
    onSaveCycleAsPayslip: (
        cycle: PayCycleInfo,
        breakdown: CyclePayrollBreakdown,
        workingDays: Double,
        absentDays: Double,
        lateDays: Double,
        weeklyOffDays: Double,
        holidayDays: Double,
        cOffDays: Double,
        otHours: Double
    ) -> Unit,
    modifier: Modifier = Modifier
) {
    val todayKey = remember { PayCycleDateHelper.todayKey() }
    val initialCyclePair = remember(config.cycleStartDay) {
        PayCycleDateHelper.currentCycleForToday(config.cycleStartDay)
    }

    var activeYear by rememberSaveable { mutableIntStateOf(initialCyclePair.first) }
    var activeMonth by rememberSaveable { mutableIntStateOf(initialCyclePair.second) }
    var selectedDateKey by rememberSaveable { mutableStateOf(todayKey) }

    val cycle = remember(activeYear, activeMonth, config.cycleStartDay) {
        PayCycleDateHelper.generateCycle(activeYear, activeMonth, config.cycleStartDay)
    }

    // Apply any scheduled salary raise effective on or before this month
    val activeRevision = remember(salaryRevisions, cycle.monthOrder) {
        PayrollCalculator.activeRevisionForMonth(salaryRevisions, cycle.monthOrder)
    }
    val activeConfig = remember(config, salaryRevisions, cycle.monthOrder) {
        PayrollCalculator.effectiveConfigForMonth(config, salaryRevisions, cycle.monthOrder)
    }

    LaunchedEffect(cycle.periodStart, cycle.periodEnd, autoSyncBdHolidays) {
        if (autoSyncBdHolidays) {
            val startYear = cycle.periodStart.take(4).toIntOrNull()
            val endYear = cycle.periodEnd.take(4).toIntOrNull()
            if (startYear != null) onEnsureYearHolidaysSynced(startYear)
            if (endYear != null && endYear != startYear) onEnsureYearHolidaysSynced(endYear)
        }
    }

    LaunchedEffect(cycle.monthOrder) {
        if (selectedDateKey !in cycle.dates) {
            selectedDateKey = if (todayKey in cycle.dates) todayKey else cycle.dates.first()
        }
    }

    val dayMap = remember(attendanceDays) {
        attendanceDays.associateBy { it.dateKey }
    }

    fun effectiveEntryFor(dateKey: String): AttendanceDayEntity {
        dayMap[dateKey]?.let { return it }
        val govtHoliday = if (autoSyncBdHolidays) bdHolidays[dateKey] else null
        if (govtHoliday != null) {
            return AttendanceDayEntity(
                dateKey = dateKey,
                status = "HOLIDAY",
                otHours = 0.0,
                note = govtHoliday.name
            )
        }
        return AttendanceDayEntity(
            dateKey = dateKey,
            status = PayCycleDateHelper.defaultStatusForDate(dateKey, activeConfig.weeklyOffDay),
            otHours = 0.0,
            note = ""
        )
    }

    val selectedEntry = effectiveEntryFor(selectedDateKey)
    val selectedGovtHoliday = if (autoSyncBdHolidays) bdHolidays[selectedDateKey] else null

    var editStatus by remember(selectedDateKey, selectedEntry.status) {
        mutableStateOf(selectedEntry.status)
    }
    var editOtText by remember(selectedDateKey, selectedEntry.otHours) {
        mutableStateOf(if (selectedEntry.otHours == 0.0) "0" else trimZero(selectedEntry.otHours))
    }
    var editNote by remember(selectedDateKey, selectedEntry.note) {
        mutableStateOf(selectedEntry.note)
    }

    val cycleEntries = cycle.dates.map { effectiveEntryFor(it) }
    val cycleCalendarDays = cycle.dates.size
    val presentCount = cycleEntries.count { it.status == "PRESENT" || it.status == "LATE" }.toDouble()
    val lateCount = cycleEntries.count { it.status == "LATE" }.toDouble()
    val absentCount = cycleEntries.count { it.status == "BASIC_ABSENT" }.toDouble()
    val weeklyOffCount = cycleEntries.count { it.status == "FRIDAY" }.toDouble()
    val holidayCount = cycleEntries.count { it.status == "HOLIDAY" }.toDouble()
    val cOffCount = cycleEntries.count { it.status == "COFF" }.toDouble()
    val totalOtHours = cycleEntries.sumOf { it.otHours }

    val breakdown = PayrollCalculator.calculateCyclePayroll(
        config = activeConfig,
        cycleCalendarDays = cycleCalendarDays,
        workingDays = presentCount,
        absentDays = absentCount,
        lateDays = lateCount,
        otHours = totalOtHours
    )
    val symbol = activeConfig.currencySymbol
    val isViewingTodayCycle = todayKey in cycle.dates
    val totalAllowancesAndBonus = PayrollCalculator.round2(
        breakdown.transportAmount + breakdown.foodAmount + breakdown.attendanceBonusEarned
    )

    Column(
        modifier = modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp)
            .testTag("calendar_tab_container"),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Calendar Card
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
            elevation = CardDefaults.cardElevation(defaultElevation = 1.dp),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = {
                            val (y, m) = PayCycleDateHelper.shiftMonth(activeYear, activeMonth, -1)
                            activeYear = y
                            activeMonth = m
                        },
                        modifier = Modifier.testTag("calendar_prev_month_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowLeft,
                            contentDescription = "Previous Month"
                        )
                    }

                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Text(
                            text = cycle.monthTitle,
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "${cycle.periodStart} – ${cycle.periodEnd}",
                            fontFamily = JetBrainsMono,
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    IconButton(
                        onClick = {
                            val (y, m) = PayCycleDateHelper.shiftMonth(activeYear, activeMonth, 1)
                            activeYear = y
                            activeMonth = m
                        },
                        modifier = Modifier.testTag("calendar_next_month_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.KeyboardArrowRight,
                            contentDescription = "Next Month"
                        )
                    }
                }

                if (!isViewingTodayCycle || selectedDateKey != todayKey) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.End
                    ) {
                        TextButton(
                            onClick = {
                                val (ty, tm) = PayCycleDateHelper.currentCycleForToday(activeConfig.cycleStartDay)
                                activeYear = ty
                                activeMonth = tm
                                selectedDateKey = todayKey
                            },
                            modifier = Modifier.testTag("calendar_jump_today_button")
                        ) {
                            Icon(
                                imageVector = Icons.Default.Today,
                                contentDescription = "Jump to Today",
                                modifier = Modifier.size(16.dp)
                            )
                            Text("Today", modifier = Modifier.padding(start = 4.dp))
                        }
                    }
                } else {
                    Spacer(modifier = Modifier.height(8.dp))
                }

                val weekDays = listOf("Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat")
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    weekDays.forEach { dayName ->
                        Text(
                            text = dayName,
                            style = MaterialTheme.typography.labelMedium,
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            textAlign = TextAlign.Center,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                Spacer(modifier = Modifier.height(8.dp))

                val leadingBlanks = (cycle.firstDayOfWeek - Calendar.SUNDAY).coerceIn(0, 6)
                val gridCells: List<String?> = List(leadingBlanks) { null } + cycle.dates
                val rows = gridCells.chunked(7)

                Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    rows.forEach { rowDates ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            for (i in 0 until 7) {
                                val dateKey = rowDates.getOrNull(i)
                                if (dateKey != null) {
                                    val entry = effectiveEntryFor(dateKey)
                                    val isSelected = dateKey == selectedDateKey
                                    val isToday = dateKey == todayKey
                                    val isGovtHoliday = autoSyncBdHolidays && bdHolidays.containsKey(dateKey)
                                    CalendarDayCell(
                                        dateKey = dateKey,
                                        entry = entry,
                                        isSelected = isSelected,
                                        isToday = isToday,
                                        isGovtHoliday = isGovtHoliday,
                                        onClick = { selectedDateKey = dateKey },
                                        modifier = Modifier.weight(1f)
                                    )
                                } else {
                                    Spacer(modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }

                Spacer(modifier = Modifier.height(12.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    StatusDotLegend(Color(0xFF0E8A63), "Work (${presentCount.toInt()})")
                    StatusDotLegend(Color(0xFF0B4657), "Off (${weeklyOffCount.toInt()})")
                    StatusDotLegend(Color(0xFFD97706), "Hol (${(holidayCount + cOffCount).toInt()})")
                    StatusDotLegend(Color(0xFF94A3B8), "Abs (${absentCount.toInt()})")
                }
            }
        }

        // Day Attendance & OT Editor
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = PayCycleDateHelper.formatShortDisplayDate(selectedDateKey),
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    if (selectedDateKey == todayKey) {
                        Surface(
                            color = MaterialTheme.colorScheme.primaryContainer,
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text(
                                text = "TODAY",
                                fontFamily = JetBrainsMono,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.onPrimaryContainer,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                if (selectedGovtHoliday != null) {
                    Surface(
                        color = MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.7f),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Default.EventAvailable,
                                contentDescription = "Bangladesh Government Holiday",
                                tint = MaterialTheme.colorScheme.onSecondaryContainer,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = selectedGovtHoliday.name,
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold,
                                color = MaterialTheme.colorScheme.onSecondaryContainer
                            )
                        }
                    }
                }

                val statusOptions = listOf(
                    "PRESENT" to "Present",
                    "BASIC_ABSENT" to "Absent",
                    "FRIDAY" to "Off Day",
                    "HOLIDAY" to "Holiday",
                    "COFF" to "C-Off",
                    "LATE" to "Late"
                )
                statusOptions.chunked(3).forEach { rowStatuses ->
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        rowStatuses.forEach { (st, label) ->
                            FilterChip(
                                selected = editStatus == st,
                                onClick = {
                                    editStatus = st
                                    if (st == "BASIC_ABSENT" || st == "FRIDAY" || st == "HOLIDAY") {
                                        editOtText = "0"
                                    }
                                },
                                label = { Text(label, maxLines = 1) },
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    listOf("0", "2", "4", "6").forEach { hr ->
                        FilterChip(
                            selected = editOtText == hr || editOtText == "$hr.0",
                            onClick = { editOtText = hr },
                            label = { Text("${hr}h OT", fontFamily = JetBrainsMono) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedTextField(
                        value = editOtText,
                        onValueChange = { editOtText = it },
                        label = { Text("OT Hours") },
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        singleLine = true,
                        modifier = Modifier.weight(1f).testTag("calendar_day_ot_input")
                    )
                    OutlinedTextField(
                        value = editNote,
                        onValueChange = { editNote = it },
                        label = { Text("Note") },
                        singleLine = true,
                        modifier = Modifier.weight(1.5f).testTag("calendar_day_note_input")
                    )
                }

                Button(
                    onClick = {
                        onSaveDay(
                            AttendanceDayEntity(
                                dateKey = selectedDateKey,
                                status = editStatus,
                                otHours = editOtText.toDoubleOrNull()?.coerceIn(0.0, 24.0) ?: 0.0,
                                note = editNote.trim()
                            )
                        )
                    },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("calendar_save_day_button")
                ) {
                    Text("Save Day")
                }
            }
        }

        // Clean Month Pay Estimate Card (quiet deductions, clear Net Pay headline)
        Card(
            shape = RoundedCornerShape(20.dp),
            colors = CardDefaults.cardColors(
                containerColor = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.42f)
            ),
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.primary.copy(alpha = 0.18f)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = "${cycle.monthTitle} Estimate",
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        Text(
                            text = PayrollCalculator.formatCurrency(breakdown.netPayable, symbol),
                            fontFamily = JetBrainsMono,
                            style = MaterialTheme.typography.headlineSmall,
                            fontWeight = FontWeight.Bold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                    if (activeRevision != null) {
                        Surface(
                            color = MaterialTheme.colorScheme.tertiaryContainer,
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Default.TrendingUp,
                                    contentDescription = "Updated Salary",
                                    tint = MaterialTheme.colorScheme.onTertiaryContainer,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(
                                    text = "From ${activeRevision.effectiveLabel.take(3)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.onTertiaryContainer
                                )
                            }
                        }
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.5f))

                CalendarSummaryRow(
                    label = "Base Salary",
                    value = PayrollCalculator.formatCurrency(activeConfig.fixedGross, symbol)
                )
                if (breakdown.otAmount > 0 || totalOtHours > 0) {
                    CalendarSummaryRow(
                        label = "Overtime (${trimZero(totalOtHours)}h)",
                        value = PayrollCalculator.formatCurrency(breakdown.otAmount, symbol)
                    )
                }
                if (totalAllowancesAndBonus > 0) {
                    CalendarSummaryRow(
                        label = "Allowances & Bonus",
                        value = PayrollCalculator.formatCurrency(totalAllowancesAndBonus, symbol)
                    )
                }
                if (breakdown.totalDeductions > 0) {
                    CalendarSummaryRow(
                        label = "Deductions",
                        value = "-${PayrollCalculator.formatCurrency(breakdown.totalDeductions, symbol)}",
                        muted = true
                    )
                }

                Spacer(modifier = Modifier.height(4.dp))
                FilledTonalButton(
                    onClick = {
                        onSaveCycleAsPayslip(
                            cycle,
                            breakdown,
                            presentCount,
                            absentCount,
                            lateCount,
                            weeklyOffCount,
                            holidayCount,
                            cOffCount,
                            totalOtHours
                        )
                    },
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .testTag("calendar_save_cycle_payslip_button")
                ) {
                    Icon(
                        imageVector = Icons.Default.BookmarkAdded,
                        contentDescription = "Save Month to Overview",
                        modifier = Modifier.size(18.dp)
                    )
                    Text(
                        text = "Save ${cycle.monthTitle} to Overview",
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.padding(start = 8.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))
    }
}

@Composable
private fun CalendarDayCell(
    dateKey: String,
    entry: AttendanceDayEntity,
    isSelected: Boolean,
    isToday: Boolean,
    isGovtHoliday: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val dayNumber = dateKey.takeLast(2).toIntOrNull()?.toString() ?: dateKey.takeLast(2)

    val bgColor = when (entry.status) {
        "BASIC_ABSENT" -> Color(0xFFF1F5F9)
        "FRIDAY" -> Color(0xFFDCEEF5)
        "HOLIDAY", "COFF" -> Color(0xFFFEF3C7)
        "LATE" -> Color(0xFFFFEDD5)
        else -> Color(0xFFD1FAE5)
    }
    val textColor = when (entry.status) {
        "BASIC_ABSENT" -> Color(0xFF475569)
        "FRIDAY" -> Color(0xFF0B4657)
        "HOLIDAY", "COFF" -> Color(0xFF92400E)
        "LATE" -> Color(0xFF9A3412)
        else -> Color(0xFF065F46)
    }

    val borderStroke = when {
        isSelected -> Modifier.border(2.dp, MaterialTheme.colorScheme.primary, RoundedCornerShape(10.dp))
        isToday -> Modifier.border(1.5.dp, MaterialTheme.colorScheme.secondary, RoundedCornerShape(10.dp))
        else -> Modifier
    }

    Box(
        modifier = modifier
            .height(50.dp)
            .background(bgColor, RoundedCornerShape(10.dp))
            .then(borderStroke)
            .clickable { onClick() }
            .padding(2.dp)
            .testTag("calendar_cell_$dateKey"),
        contentAlignment = Alignment.Center
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                Text(
                    text = dayNumber,
                    fontFamily = JetBrainsMono,
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = if (isToday || isSelected) FontWeight.Bold else FontWeight.SemiBold,
                    color = textColor
                )
                if (isGovtHoliday) {
                    Box(
                        modifier = Modifier
                            .size(5.dp)
                            .background(Color(0xFFD97706), CircleShape)
                    )
                }
            }
            Text(
                text = when (entry.status) {
                    "BASIC_ABSENT" -> "ABS"
                    "FRIDAY" -> "OFF"
                    "HOLIDAY" -> "HOL"
                    "COFF" -> "COFF"
                    "LATE" -> if (entry.otHours > 0) "${trimZero(entry.otHours)}h" else "LATE"
                    else -> if (entry.otHours > 0) "${trimZero(entry.otHours)}h" else "•"
                },
                fontFamily = JetBrainsMono,
                style = MaterialTheme.typography.labelSmall,
                color = textColor
            )
        }
    }
}

private fun trimZero(v: Double): String = if (v % 1.0 == 0.0) v.toInt().toString() else v.toString()

@Composable
private fun StatusDotLegend(color: Color, text: String) {
    Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Box(
            modifier = Modifier
                .size(8.dp)
                .background(color, CircleShape)
        )
        Text(
            text = text,
            style = MaterialTheme.typography.labelMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )
    }
}

@Composable
private fun CalendarSummaryRow(
    label: String,
    value: String,
    bold: Boolean = false,
    muted: Boolean = false
) {
    val color = if (muted) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Normal,
            color = color,
            modifier = Modifier.weight(1f)
        )
        Text(
            text = value,
            fontFamily = JetBrainsMono,
            style = MaterialTheme.typography.bodyMedium,
            fontWeight = if (bold) FontWeight.Bold else FontWeight.Medium,
            color = color
        )
    }
}
