# Water Sanitation Program — Power Apps + SharePoint Lists Specification

> Converts the standalone `water-tracker.html` (3,458 lines) into a canvas Power App backed by SharePoint Lists.

---

## 1. SharePoint List Schemas

Create these 6 lists on your SharePoint site. Use **Site Contents → New → List**.

### 1.1 WSP_Locations

| Column Name | Type | Details |
|---|---|---|
| Title | Single line of text | **Point ID** (e.g. `UG06-1F`) — primary key |
| DisplayName | Single line of text | Display name (e.g. `UG06 1F Pantry`) |
| WaterType | Choice | `Drinking Fountain`, `Swimming Pool`, `Dental Water`, `Decorative Fountain`, `Potable Water` |
| BldgCat | Single line of text | Building / Category (e.g. `UG06`) |
| Area | Single line of text | Area description (e.g. `Pantry`, `Kitchen Sink`) |
| AreaLink | Hyperlink | Optional URL to area map/photo |
| Frequency | Choice | `Default`, `Weekly`, `Monthly`, `Quarterly`, `Annually`, `Nil` |
| SampleMonths | Multi-line of text | JSON array of month numbers, e.g. `[1,4,7,10]`. Empty = all months |
| OneOff | Yes/No | Default: No |
| Status | Choice | `Active`, `Out of Order`, `Renovating`, `Inactive` — Default: `Active` |

### 1.2 WSP_Parameters

| Column Name | Type | Details |
|---|---|---|
| Title | Single line of text | **Parameter ID** (e.g. `pH`, `HPC`, `ECOLI`) |
| DisplayName | Single line of text | Display name (e.g. `Chlorine`) |
| Category | Choice | `Physical`, `Microbiological`, `Specific Pathogen`, `Inorganic`, `Metals`, `Chemical`, `Other` |
| Unit | Single line of text | e.g. `mg/L`, `NTU`, `CFU/mL` |
| ReportingLevel | Number | Decimal, e.g. `0.5` |
| ReferenceLevel | Single line of text | e.g. `6.5-8.5` or `500` |
| ValueType | Choice | `Decimal`, `Integer`, `Detected/Not Detected` |
| IsStrict | Yes/No | Default: No. If Yes, use `<` instead of `≤` for limit checks (e.g. Legionella) |
| IsBuiltIn | Yes/No | Default: Yes. Marks the 18 seed parameters |

### 1.3 WSP_Limits

| Column Name | Type | Details |
|---|---|---|
| Title | Calculated | Auto: `ParamID_WaterType` (e.g. `pH_DRINKING`) |
| ParamID | Single line of text | References WSP_Parameters Title |
| WaterType | Choice | Same choices as WSP_Locations.WaterType |
| LimitValue | Single line of text | Range `6.5-8.5` or max `500` |

> **Composite key**: (ParamID + WaterType). One row per parameter-water-type combination.

### 1.4 WSP_Records

| Column Name | Type | Details |
|---|---|---|
| Title | Single line of text | Auto-generated unique ID (GUID short) |
| SamplingPointID | Single line of text | References WSP_Locations Title |
| WaterType | Choice | Same choices |
| SamplingDate | Date Only | |
| SamplingType | Choice | `Scheduled`, `Re-sampling`, `Investigation`, `One-time` |
| ReportNumber | Single line of text | e.g. `5001` |
| Status | Choice | `Pass`, `Failed - Re-sampling Required` |
| CorrectiveAction | Multi-line of text | |
| Remarks | Multi-line of text | |
| TestResultsJSON | Multi-line of text | JSON: `{"pH":7.2,"TURB":0.3,"HPC":{"b":true},"ECOLI":{"e":"not_detected"}}` |
| OverallResult | Calculated or Power Fx | `Pass` / `Fail` / `N/A` — computed on read |
| Created | Date/Time | Auto: Created column ( SharePoint default) |
| CreatedBy | Person | Auto: Created By column (SharePoint default) |

> **Attachments**: Use SharePoint's native attachment feature on WSP_Records items for report PDFs.

### 1.5 WSP_Presets

| Column Name | Type | Details |
|---|---|---|
| Title | Single line of text | Preset name (e.g. `Basic Microbiological`) |
| ParamIDs | Multi-line of text | JSON array: `["pH","TURB","HPC","ECOLI","TC"]` |

### 1.6 WSP_Settings

| Column Name | Type | Details |
|---|---|---|
| Title | Single line of text | Setting key (e.g. `AdminHash`, `Theme`) |
| Value | Multi-line of text | Setting value |

> Key-value store for app-wide config. Pre-populate with:
> - `AdminHash` → SHA-256 of admin password
> - `Theme` → `light` or `dark`

---

## 2. Seed Data

### 2.1 Water Types (hardcoded in app, no list needed)

| Key | Name | Default Frequency |
|---|---|---|
| DRINKING | Drinking Fountain | Annually |
| SPW | Swimming Pool | Weekly |
| DENTAL | Dental Water | Quarterly |
| FOUNTAIN | Decorative Fountain | Monthly |
| POTABLE | Potable Water | Monthly |

### 2.2 Built-in Parameters (18 rows in WSP_Parameters)

| ParamID | DisplayName | Category | Unit | ValueType | ReportingLevel | ReferenceLevel | IsStrict |
|---|---|---|---|---|---|---|---|
| pH | pH | Physical | pH unit | Decimal | 0.1 | 6.5-8.5 | No |
| TURB | Turbidity | Physical | NTU | Decimal | 0.2 | 0.5 | No |
| TEMP | Temperature | Physical | °C | Decimal | 0.1 | 25 | No |
| HPC | HPC | Microbiological | CFU/mL | Integer | 1 | 500 | No |
| ECOLI | E. coli | Microbiological | CFU/100mL | Integer | 1 | 0 | No |
| TC | Total Coliform | Microbiological | CFU/100mL | Integer | 1 | 0 | No |
| LEG | Legionella | Specific Pathogen | CFU/mL | Integer | 10 | 10 | **Yes** |
| VC | Vibrio cholerae | Specific Pathogen | per 100mL | Detected/Not Detected | 1 | 0 | No |
| PB | Lead | Metals | µg/L | Decimal | 5 | 10 | No |
| CU | Copper | Metals | mg/L | Decimal | 0.05 | 1 | No |
| NI | Nickel | Metals | µg/L | Decimal | 1 | 70 | No |
| SB | Antimony | Metals | µg/L | Decimal | 2.5 | 10 | No |
| AS | Arsenic | Metals | µg/L | Decimal | 2.5 | 10 | No |
| CD | Cadmium | Metals | µg/L | Decimal | 2.5 | 3 | No |
| CR | Chromium | Metals | µg/L | Decimal | 0.25 | 50 | No |
| ZN | Zinc | Metals | mg/L | Decimal | 0.1 | 3 | No |
| F | Fluoride | Chemical | mg/L | Decimal | 0.2 | 1.5 | No |
| N | Nitrate | Chemical | mg/L | Decimal | 2.2 | 10 | No |
| S | Sulfate | Chemical | mg/L | Decimal | 5 | 250 | No |

### 2.3 Built-in Limits (rows in WSP_Limits)

**Drinking Fountain (DRINKING)**:
pH: 6.5-8.5, TURB: 0.5, TEMP: 25, HPC: 500, ECOLI: 0, TC: 0, LEG: 10, PB: 10, CU: 1, NI: 70, SB: 10, AS: 10, CD: 3, CR: 50, ZN: 3, F: 1.5, N: 10, S: 250

**Swimming Pool (SPW)**:
pH: 7.2-7.8, TURB: 5, TEMP: 30, HPC: 200, ECOLI: 0, TC: 0, LEG: 10, VC: 0

**Dental Water (DENTAL)**:
HPC: 200, ECOLI: 0, TC: 0, LEG: 10, PB: 10, CU: 1, F: 1.5, N: 10

**Decorative Fountain (FOUNTAIN)**:
pH: 6.5-9.0, TURB: 0.5, LEG: 10, HPC: 1000

**Potable Water (POTABLE)**:
pH: 6.5-8.5, TURB: 0.5, HPC: 500, ECOLI: 0, TC: 0, PB: 10, CU: 1, F: 1.5, N: 10, S: 250

---

## 3. App Structure

### 3.1 Screens

| # | Screen Name | Purpose |
|---|---|---|
| 1 | scrDashboard | Stats cards + filtered recent samples table |
| 2 | scrSchedule | Schedule view with overdue/this/next/future tabs |
| 3 | scrAddRecord | Form to add/edit sampling record |
| 4 | scrRecords | Searchable/filterable records gallery |
| 5 | scrLocations | Locations CRUD with inline status/frequency editing |
| 6 | scrParameters | Parameters CRUD with limits management |
| 7 | scrRecordDetail | Detail view modal (overlay screen or container) |

### 3.2 Navigation

Bottom nav bar (or left sidebar for tablet):
```
Dashboard | Schedule | Add Record | Records | Locations | Parameters
```

### 3.3 Global Variables (App.OnStart)

```powerfx
// Water type lookup table
Set(WaterTypes, Table(
    {Key:"DRINKING", Name:"Drinking Fountain", DefaultFreq:"Annually"},
    {Key:"SPW",      Name:"Swimming Pool",     DefaultFreq:"Weekly"},
    {Key:"DENTAL",   Name:"Dental Water",      DefaultFreq:"Quarterly"},
    {Key:"FOUNTAIN", Name:"Decorative Fountain",DefaultFreq:"Monthly"},
    {Key:"POTABLE",  Name:"Potable Water",     DefaultFreq:"Monthly"}
));

// Status options
Set(StatusOpts, Table(
    {Key:"active",     Name:"Active"},
    {Key:"outoforder", Name:"Out of Order"},
    {Key:"renovating", Name:"Renovating"},
    {Key:"inactive",   Name:"Inactive"}
));

// Frequency options
Set(FreqOpts, Table(
    {Key:"W", Name:"Weekly",    Days:7},
    {Key:"M", Name:"Monthly",   Days:30},
    {Key:"Q", Name:"Quarterly", Days:90},
    {Key:"Y", Name:"Annually",  Days:365},
    {Key:"N", Name:"Nil",       Days:0}
));

// Admin state
Set(gIsAdmin, false);

// Load collections from SharePoint
Concurrent(
    ClearCollect(colLocations, 'WSP_Locations');
    ClearCollect(colParameters, Sort('WSP_Parameters', DisplayName));
    ClearCollect(colLimits, 'WSP_Limits');
    ClearCollect(colRecords, Sort('WSP_Records', SamplingDate, Descending));
    ClearCollect(colPresets, 'WSP_Presets');
    ClearCollect(colSettings, 'WSP_Settings')
);
```

---

## 4. Power Fx Formulas by Screen

### 4.1 Dashboard (scrDashboard)

**Stats cards** — `OnVisible`:

```powerfx
// Period filter
Set(dashPeriod, drpPeriod.Selected.Value);  // "Month", "Year", "All"
Set(dashMonth, drpMonth.Selected.Value);     // 1-12
Set(dashYear, drpYear.Selected.Value);       // e.g. 2026
Set(dashResult, drpResult.Selected.Value);   // "All", "Pass", "Fail"

// Filtered records
ClearCollect(dashFiltered,
    Filter(colRecords,
        (dashPeriod = "All" ||
         (dashPeriod = "Year" && Year(SamplingDate) = dashYear) ||
         (dashPeriod = "Month" && Year(SamplingDate) = dashYear && Month(SamplingDate) = dashMonth)
        )
    )
);

// Stats
Set(sTotal, CountRows(dashFiltered));
Set(sPass, CountRows(Filter(dashFiltered, OverallResult = "Pass")));
Set(sFail,  CountRows(Filter(dashFiltered, OverallResult = "Fail")));
Set(sRetest, CountRows(Filter(dashFiltered, SamplingType = "Re-sampling")));
Set(sPoints, CountRows(Distinct(dashFiltered, SamplingPointID)));
```

**Recent samples gallery** — `Items`:

```powerfx
SortByColumns(
    If(dashResult = "All", dashFiltered,
       Filter(dashFiltered, OverallResult = dashResult)),
    "SamplingDate", Descending
)
```

### 4.2 Schedule (scrSchedule)

**Schedule calculation** — the core logic. Create a **collection** on `OnVisible`:

```powerfx
// For each active location, compute next due date
Clear(colSchedule);
ForAll(
    Filter(colLocations, Status = "active" || Status.Value = "active"),
    With(
        {
            loc: ThisRecord,
            lastRec: First(Sort(Filter(colRecords, SamplingPointID = ThisRecord.Title), SamplingDate, Descending)),
            freq: If(
                !IsBlank(ThisRecord.Frequency) && ThisRecord.Frequency.Value <> "Default",
                LookUp(FreqOpts, Name = ThisRecord.Frequency.Value).Days,
                30  // default monthly
            )
        },
        With(
            {
                dueDate: If(
                    !IsBlank(lastRec),
                    DateAdd(lastRec.SamplingDate, freq, Days),
                    Date(Year(Today()), Month(Today()) + 1, 0)  // end of current month
                ),
                daysUntil: If(
                    !IsBlank(lastRec),
                    DateDiff(Today(), DateAdd(lastRec.SamplingDate, freq, Days)),
                    0
                )
            },
            Collect(colSchedule, {
                PointID: loc.Title,
                PointName: loc.DisplayName,
                Bldg: loc.BldgCat,
                WaterType: loc.WaterType,
                LastDate: If(!IsBlank(lastRec), lastRec.SamplingDate, Blank()),
                DueDate: dueDate,
                DaysUntil: daysUntil,
                SchedStatus: If(
                    daysUntil < 0, "overdue",
                    daysUntil <= 0 && DateValue(dueDate) <= Date(Year(Today()), Month(Today()) + 1, 0), "this",
                    DateValue(dueDate) <= Date(Year(Today()), Month(Today()) + 2, 0), "next",
                    "future"
                )
            })
        )
    )
);
```

**Schedule gallery** — `Items`:

```powerfx
Switch(schedMode,
    "overdue", Filter(colSchedule, SchedStatus = "overdue"),
    "this",    Filter(colSchedule, SchedStatus = "this"),
    "next",    Filter(colSchedule, SchedStatus = "next"),
    "full",    Sort(colSchedule, DueDate, Ascending)
)
```

### 4.3 Add Record (scrAddRecord)

**Water type dropdown** — `Items`:
```powerfx
WaterTypes
```

**Sampling points gallery** — `Items` (filtered by selected water type, grouped by building):
```powerfx
SortByColumns(
    Filter(colLocations,
        WaterType.Value = drpWaterType.Selected.Key,
        Status.Value = "active" || Status = "active"
    ),
    "BldgCat", Ascending, "DisplayName", Ascending
)
```

**Parameter input gallery** — `Items`:
```powerfx
colParameters
```

Each row has:
- Checkbox: `chkTested` — whether this parameter was tested
- If ValueType = `Detected/Not Detected`: Dropdown with `Detected` / `Not Detected`
- If ValueType = `Decimal` or `Integer`:
  - Checkbox: `chkBelowRL` — below reporting level
  - Text input: `txtValue` — numeric value (conditional: `DisplayMode = If(chkBelowRL.Value, Disabled, Edit)`)

**Save button** — `OnSelect`:

```powerfx
// Validate
If(
    IsBlank(drpWaterType.Selected),
    Notify("Select water type", NotificationType.Error),
    CountRows(Filter(galPoints.AllItems, chkSelected.Value)) = 0,
    Notify("Select at least one sampling point", NotificationType.Error),

    // Build TestResults JSON
    Set(testResultsJSON,
        JSON(
            With(
                {results: Gallery(colParameters,
                    If(chkTested.Value,
                        If(ValueType = "Detected/Not Detected",
                            {param: ParamID, value: drpDN.Selected.Value},
                            If(chkBelowRL.Value,
                                {param: ParamID, belowRL: true},
                                {param: ParamID, value: Value(txtValue.Text)}
                            )
                        ),
                        Blank()
                    )
                )},
                results
            )
        )
    );

    // Create one record per selected sampling point
    ForAll(
        Filter(galPoints.AllItems, chkSelected.Value),
        Patch('WSP_Records', Defaults('WSP_Records'), {
            Title: Text(Now(), "yyyymmddhhmmss") & Right(Text(Rand()*10000), 4),
            SamplingPointID: ThisRecord.Title,
            WaterType: drpWaterType.Selected.Key,
            SamplingDate: dteSampling.SelectedDate,
            SamplingType: drpSamplingType.Selected.Value,
            ReportNumber: txtReport.Text,
            Status: drpStatus.Selected.Value,
            CorrectiveAction: txtCA.Text,
            Remarks: txtRemarks.Text,
            TestResultsJSON: testResultsJSON
        })
    );

    Notify("Record(s) saved!", NotificationType.Success);
    Refresh('WSP_Records');
    Navigate(scrRecords);
)
```

### 4.4 Records (scrRecords)

**Gallery** — `Items`:

```powerfx
SortByColumns(
    Filter(colRecords,
        (IsBlank(txtSearch.Text) ||
         SamplingPointID in txtSearch.Text ||
         ReportNumber in txtSearch.Text ||
         WaterType.Value in txtSearch.Text),
        (IsBlank(drpFilterWT.Selected) || drpFilterWT.Selected.Key = "All" || WaterType.Value = drpFilterWT.Selected.Key),
        (IsBlank(drpFilterBld.Selected) || drpFilterBld.Selected.Value = "All" || SamplingPointID in Filter(colLocations, BldgCat = drpFilterBld.Selected.Value).Title),
        (IsBlank(drpFilterResult.Selected) || drpFilterResult.Selected.Value = "All" || OverallResult = drpFilterResult.Selected.Value)
    ),
    "SamplingDate", Descending
)
```

**OverallResult** — computed column. Add to `colRecords` on load:

```powerfx
// After loading colRecords, add computed OverallResult
ClearCollect(colRecordsWithResult,
    AddColumns(colRecords, "OverallResult",
        With(
            {results: If(!IsBlank(TestResultsJSON), ParseJSON(TestResultsJSON), Blank())},
            If(IsBlank(results), "N/A",
                With(
                    {hasFail: false, hasTested: false},
                    // Parse JSON and check each parameter against limits
                    // This is simplified — full implementation needs ForAll over parsed JSON
                    If(hasFail, "Fail", If(hasTested, "Pass", "N/A"))
                )
            )
        )
    )
);
```

> **Note**: Parsing JSON in Power Fx is limited. For production, consider a **Power Automate flow** that computes OverallResult on item create/update and writes it to a dedicated column.

### 4.5 Record Detail (overlay or scrRecordDetail)

**Pass/Fail check per parameter**:

```powerfx
// For each tested parameter in the record's TestResultsJSON:
// 1. Look up the limit: LookUp(colLimits, ParamID = paramId && WaterType = record.WaterType)
// 2. If limit is range (contains "-"):
//    Split by "-" → check value >= lower && value <= upper
// 3. If limit is max:
//    If parameter IsStrict: value < limit
//    Else: value <= limit
// 4. Below RL = always pass
// 5. Detected/Not Detected: "not_detected" = pass, "detected" = fail
```

**24-hour edit rule**:

```powerfx
// Edit button DisplayMode:
If(
    gIsAdmin || DateDiff(ThisItem.Created, Now(), Hours) < 24,
    DisplayMode.Edit,
    DisplayMode.Disabled
)
```

### 4.6 Locations (scrLocations)

**Gallery** — `Items`:

```powerfx
SortByColumns(
    Filter(colLocations,
        (IsBlank(txtLocSearch.Text) ||
         Title in txtLocSearch.Text ||
         DisplayName in txtLocSearch.Text ||
         BldgCat in txtLocSearch.Text),
        (IsBlank(drpLocWT.Selected) || drpLocWT.Selected.Key = "All" || WaterType.Value = drpLocWT.Selected.Key),
        (IsBlank(drpLocStatus.Selected) || drpLocStatus.Selected.Value = "All" || Status.Value = drpLocStatus.Selected.Value),
        (chkShowInactive.Value || Status.Value <> "inactive")
    ),
    locSortCol, If(locSortDir = "asc", SortOrder.Ascending, SortOrder.Descending)
)
```

**Status dropdown** — `OnChange` (inline edit):

```powerfx
Patch('WSP_Locations', ThisItem, {Status: {Value: Self.Selected.Value}});
Notify("Status updated", NotificationType.Success)
```

**Add/Edit form** — same pattern as other forms with `Patch()`.

### 4.7 Parameters (scrParameters)

**Gallery** — `Items`:

```powerfx
SortByColumns(
    Filter(colParameters,
        (IsBlank(txtParamSearch.Text) ||
         DisplayName in txtParamSearch.Text ||
         Title in txtParamSearch.Text),
        (IsBlank(drpParamCat.Selected) || drpParamCat.Selected.Value = "All" || Category.Value = drpParamCat.Selected.Value)
    ),
    "DisplayName", Ascending
)
```

**Limits sub-gallery** (in edit form) — `Items`:

```powerfx
// Show one row per water type with current limit
AddColumns(WaterTypes, "CurrentLimit",
    Coalesce(
        LookUp(colLimits, ParamID = editParamID && WaterType = Key).LimitValue,
        ""
    )
)
```

**Save parameter** — `OnSelect`:

```powerfx
If(
    IsBlank(editParamID),
    // New parameter
    Patch('WSP_Parameters', Defaults('WSP_Parameters'), {
        Title: Upper(txtParamID.Text),
        DisplayName: txtParamName.Text,
        Category: {Value: drpParamCat.Selected.Value},
        Unit: txtParamUnit.Text,
        ReportingLevel: Value(txtParamRL.Text),
        ReferenceLevel: txtParamRef.Text,
        ValueType: drpParamVT.Selected.Value,
        IsStrict: chkStrict.Value,
        IsBuiltIn: false
    });
    // Save limits
    ForAll(galLimits.AllItems,
        If(!IsBlank(txtLimitInput.Text),
            Patch('WSP_Limits', Defaults('WSP_Limits'), {
                Title: Upper(txtParamID.Text) & "_" & ThisRecord.Key,
                ParamID: Upper(txtParamID.Text),
                WaterType: ThisRecord.Key,
                LimitValue: txtLimitInput.Text
            })
        )
    );
    Notify("Parameter added", NotificationType.Success),

    // Edit existing
    Patch(LookUp('WSP_Parameters', Title = editParamID), {
        DisplayName: txtParamName.Text,
        Category: {Value: drpParamCat.Selected.Value},
        Unit: txtParamUnit.Text,
        ReportingLevel: Value(txtParamRL.Text),
        ReferenceLevel: txtParamRef.Text,
        ValueType: drpParamVT.Selected.Value,
        IsStrict: chkStrict.Value
    });
    Notify("Parameter updated", NotificationType.Success)
);
Refresh('WSP_Parameters');
Refresh('WSP_Limits')
```

---

## 5. Key Business Logic

### 5.1 Pass/Fail Evaluation

```powerfx
// Function: EvaluatePassFail(paramId, value, waterType) → "Pass" | "Fail" | "N/A"
// 
// 1. Get limit: LookUp(colLimits, ParamID = paramId && WaterType = waterType)
//    If blank, fall back to parameter's ReferenceLevel
//    If still blank → "N/A" (no limit defined)
//
// 2. If value type = "Detected/Not Detected":
//    "not_detected" → Pass, "detected" → Fail
//
// 3. If below reporting level → Pass (always)
//
// 4. If limit contains "-" (range):
//    Parse lower-upper → value >= lower && value <= upper → Pass
//
// 5. If limit is single number:
//    If parameter IsStrict → value < limit → Pass
//    Else → value <= limit → Pass
//
// 6. Overall: any Fail → "Fail", all pass → "Pass", no tests → "N/A"
```

### 5.2 Admin Mode

```powerfx
// On admin button press:
If(!gIsAdmin,
    Set(adminInput, TextInput("Enter admin password:"));
    If(SHA256(adminInput) = LookUp(colSettings, Title = "AdminHash").Value,
        Set(gIsAdmin, true);
        Notify("Admin mode enabled", NotificationType.Success),
        Notify("Incorrect password", NotificationType.Error)
    ),
    Set(gIsAdmin, false);
    Notify("Admin mode disabled", NotificationType.Success)
)
```

> **Note**: Power Apps doesn't have native SHA-256. Use a Power Automate flow for password hashing, or use Azure AD group membership for admin detection instead:
> ```powerfx
> Set(gIsAdmin, "HSEO-Admins" in User().Groups)
> ```

### 5.3 Delete with Reason (Admin only)

```powerfx
// Delete button OnSelect:
If(!gIsAdmin,
    Notify("Admin access required", NotificationType.Error),
    // Show confirmation dialog
    Set(showDeleteDialog, true);
    Set(deleteTargetID, ThisItem.ID)
)

// Confirm delete button:
If(IsBlank(txtDeleteReason.Text),
    Notify("Please provide a reason", NotificationType.Error),
    Remove('WSP_Records', LookUp('WSP_Records', ID = deleteTargetID));
    Notify("Record deleted", NotificationType.Success);
    Set(showDeleteDialog, false)
)
```

---

## 6. Import / Export

### 6.1 Export to Excel

Use **Power Automate** flow triggered from Power Apps:
1. Power Apps button → Run flow with filter parameters (date range, water type)
2. Flow: Get items from WSP_Records → Create Excel table → Return file URL
3. Or use `ExportData()` function (preview) for simple CSV export

### 6.2 Import from Excel

Use **Power Automate** flow:
1. Power Apps attachment control → Upload file → Pass to flow
2. Flow: Parse Excel → For each row → Patch to WSP_Records
3. Return summary (new count, error count)

### 6.3 Alternative: Use `Office365Outlook` connector

```powerfx
// Simple CSV export (no flow needed)
Set(csvContent,
    "Date,Point,WaterType,Result" & Char(10) &
    Concat(galRecords.AllItems,
        SamplingDate & "," & SamplingPointID & "," & WaterType.Value & "," & OverallResult & Char(10)
    )
);
// Save to OneDrive/SharePoint via connector
```

---

## 7. Data Migration from HTML

### 7.1 Export from HTML

In the water-tracker.html, use Import/Export tab:
1. Export Records → Excel (.xlsx)
2. Export Locations → Excel (.xlsx)

### 7.2 Import to SharePoint

**Option A: Power Automate flow**
1. Read exported Excel files
2. Map columns to SharePoint list fields
3. Create items

**Option B: SharePoint "Import from Excel" feature**
1. In each SP list → Import from Excel → Upload the exported file
2. Map columns manually

**Option C: Power Apps migration screen**
Build a one-time migration screen in the app:
1. Upload JSON backup file
2. Parse and Patch to SharePoint lists

### 7.3 TestResults JSON format

The HTML app stores test results as:
```json
{
  "pH": 7.2,
  "TURB": 0.3,
  "HPC": {"b": true},
  "ECOLI": {"e": "not_detected"},
  "LEG": 5
}
```

Power Apps stores the same format in `TestResultsJSON` (multi-line text). The parsing logic differs:
- HTML: `JSON.parse()` → direct object access
- Power Apps: `ParseJSON()` → limited; consider a flow for complex parsing

---

## 8. Limitations & Workarounds

| Feature | HTML | Power Apps | Workaround |
|---|---|---|---|
| Multi-select sampling points | Checkboxes | Gallery with checkboxes | Same pattern, works fine |
| Dynamic parameter inputs | DOM manipulation | Gallery with conditional controls | Use gallery + DisplayMode |
| JSON test results | Direct object | ParseJSON (limited) | Power Automate flow for parsing |
| Schedule calculation | JS Date math | Power Fx DateDiff/DateAdd | Pre-compute in flow if too slow |
| File attachments | Base64 in localStorage | SP native attachments | Better in Power Apps |
| Admin password | SHA-256 in JS | No native SHA-256 | Azure AD groups or flow |
| Dark theme | CSS variables | Theme property | Limited; use Power Apps theme |
| Print schedule | window.open + CSS | Power Apps print is limited | Export to PDF via flow |
| Offline support | localStorage | Power Apps offline (experimental) | Enable in settings |
| SharePoint REST API | Direct fetch | Native SP connector | Built-in, no code needed |

---

## 9. Build Order

1. **Create SharePoint lists** (Section 1) — ~30 min
2. **Seed data** (Section 2) — ~15 min (or use Power Automate to bulk insert)
3. **Power App: App.OnStart** — collections and global vars
4. **Screen: Locations** — CRUD, simplest screen
5. **Screen: Parameters** — CRUD with limits sub-gallery
6. **Screen: Add Record** — the most complex form
7. **Screen: Records** — gallery with filters
8. **Screen: Record Detail** — overlay with pass/fail display
9. **Screen: Dashboard** — stats and recent samples
10. **Screen: Schedule** — computed schedule view
11. **Import/Export flows** — Power Automate
12. **Data migration** — from HTML to SharePoint

Estimated total build time: **8–12 hours** for an experienced Power Apps developer.
