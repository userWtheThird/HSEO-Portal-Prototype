# Water Tracker — Power Apps Build Guide

> Step-by-step instructions for building the canvas app in Power Apps Studio.
> Complete the SharePoint provisioning first (`provision-water-tracker-sp.ps1`).

---

## Step 0: Prerequisites

1. **Run the provisioning script** to create all 6 SharePoint lists:
   ```powershell
   .\provision-water-tracker-sp.ps1 -SiteUrl "https://your-tenant.sharepoint.com/sites/yoursite"
   ```

2. **Create a new canvas app**:
   - Go to [make.powerapps.com](https://make.powerapps.com)
   - Create → App → Canvas app from blank
   - Name: `Water Sanitation Program`
   - Format: Tablet (landscape)
   - Click **Create**

3. **Add data sources** (left panel → Data → Add data):
   - Search for your SharePoint site
   - Add all 6 lists: `WSP_Locations`, `WSP_Parameters`, `WSP_Limits`, `WSP_Records`, `WSP_Presets`, `WSP_Settings`

---

## Step 1: App.OnStart

Select **App** from the tree view → set **OnStart** property to:

```powerfx
// ── Lookup tables ──
Set(WaterTypes, Table(
    {Key:"DRINKING", Name:"Drinking Fountain", DefaultFreq:"Annually"},
    {Key:"SPW",      Name:"Swimming Pool",     DefaultFreq:"Weekly"},
    {Key:"DENTAL",   Name:"Dental Water",      DefaultFreq:"Quarterly"},
    {Key:"FOUNTAIN", Name:"Decorative Fountain",DefaultFreq:"Monthly"},
    {Key:"POTABLE",  Name:"Potable Water",     DefaultFreq:"Monthly"}
));

Set(StatusOpts, Table(
    {Key:"active",     Name:"Active"},
    {Key:"outoforder", Name:"Out of Order"},
    {Key:"renovating", Name:"Renovating"},
    {Key:"inactive",   Name:"Inactive"}
));

Set(FreqOpts, Table(
    {Key:"W", Name:"Weekly",    Days:7},
    {Key:"M", Name:"Monthly",   Days:30},
    {Key:"Q", Name:"Quarterly", Days:90},
    {Key:"Y", Name:"Annually",  Days:365},
    {Key:"N", Name:"Nil",       Days:0}
));

Set(MonthNames, ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"]);

// ── State ──
Set(gIsAdmin, false);
Set(gCurrentUser, User());

// ── Load data ──
Concurrent(
    ClearCollect(colLocations, 'WSP_Locations');
    ClearCollect(colParameters, Sort('WSP_Parameters', DisplayName));
    ClearCollect(colLimits, 'WSP_Limits');
    ClearCollect(colRecords, Sort('WSP_Records', SamplingDate, SortOrder.Descending));
    ClearCollect(colPresets, 'WSP_Presets');
    ClearCollect(colSettings, 'WSP_Settings')
);

// ── Compute OverallResult for each record ──
ClearCollect(colRecordsFull,
    AddColumns(colRecords, "ComputedResult",
        If(IsBlank(TestResultsJSON) || TestResultsJSON = "{}", "N/A",
            "Check"  // placeholder — full eval done in detail view
        )
    )
);

Navigate(scrDashboard)
```

Click **⋯** next to App → **Run OnStart** to test.

---

## Step 2: Navigation Bar (reusable component)

Create a **Component** called `cmpNavBar`:

1. Tree view → Components → New component → Name: `cmpNavBar`
2. Add a **Container** (horizontal layout) at the bottom:
   - `Height`: 50
   - `LayoutAlignItems`: `LayoutAlignItems.Center`
   - `LayoutJustifyContent`: `LayoutJustifyContent.SpaceEvenly`
   - `Fill`: `RGBA(30, 58, 95, 1)`

3. Inside the container, add 6 **Button** controls:

| Button | Text | OnSelect |
|---|---|---|
| btnNavDash | "Dashboard" | `Navigate(scrDashboard)` |
| btnNavSched | "Schedule" | `Navigate(scrSchedule)` |
| btnNavAdd | "+ Add Record" | `Navigate(scrAddRecord)` |
| btnNavRecs | "Records" | `Navigate(scrRecords)` |
| btnNavLoc | "Locations" | `Navigate(scrLocations)` |
| btnNavParam | "Parameters" | `Navigate(scrParameters)` |

4. Style each button:
   - `Fill`: `RGBA(0,0,0,0)`
   - `Color`: `RGBA(255,255,255,0.8)`
   - `HoverFill`: `RGBA(255,255,255,0.1)`
   - `BorderRadius`: 0
   - `Size`: 12
   - `FontWeight`: `FontWeight.Semibold`

5. Add the component to every screen.

---

## Step 3: Dashboard Screen (scrDashboard)

### Layout
```
┌─────────────────────────────────────────────┐
│  Period: [dropdown]  Month: [dd] Year: [dd] │
│  Result: [dropdown]                         │
├──────┬──────┬──────┬──────┬──────┬──────────┤
│Total │ Pass │ Fail │Retest│Points│          │
├──────┴──────┴──────┴──────┴──────┘          │
│  Recent Samples (gallery)                   │
│  ┌─────────────────────────────────────┐    │
│  │ Date │ Point │ Type │ Result │ ...  │    │
│  └─────────────────────────────────────┘    │
│                                             │
│  [NavBar]                                   │
└─────────────────────────────────────────────┘
```

### Controls

**Dropdowns** (top filter bar):
- `drpPeriod`: Items = `["Month","Year","All"]`, Default = `"Month"`
- `drpMonth`: Items = `[1,2,3,4,5,6,7,8,9,10,11,12]`, Default = `Month(Today())`
- `drpYear`: Items = `[2024,2025,2026,2027]`, Default = `Year(Today())`
- `drpResult`: Items = `["All","Pass","Fail"]`, Default = `"All"`

**Stats labels** (OnVisible of screen):
```powerfx
// Filter by period
ClearCollect(dashFiltered,
    Filter(colRecordsFull,
        drpPeriod.Selected.Value = "All" ||
        (drpPeriod.Selected.Value = "Year" && Year(SamplingDate) = Value(drpYear.Selected.Value)) ||
        (drpPeriod.Selected.Value = "Month" && Year(SamplingDate) = Value(drpYear.Selected.Value) && Month(SamplingDate) = Value(drpMonth.Selected.Value))
    )
);

// Apply result filter
If(drpResult.Selected.Value = "All",
    ClearCollect(dashVisible, dashFiltered),
    ClearCollect(dashVisible, Filter(dashFiltered, OverallResult = drpResult.Selected.Value))
);

// Stats
Set(sTotal, CountRows(dashFiltered));
Set(sPass, CountRows(Filter(dashFiltered, OverallResult = "Pass")));
Set(sFail, CountRows(Filter(dashFiltered, OverallResult = "Fail")));
Set(sRetest, CountRows(Filter(dashFiltered, SamplingType.Value = "Re-sampling")));
Set(sPoints, CountRows(Distinct(dashFiltered, SamplingPointID)))
```

**Recent samples gallery** (`galDashRecent`):
- `Items`: `SortByColumns(dashVisible, "SamplingDate", SortOrder.Descending)`
- Template fields:
  - Date: `Text(ThisItem.SamplingDate, "dd mmm yyyy")`
  - Point: `ThisItem.SamplingPointID`
  - Building: `LookUp(colLocations, Title = ThisItem.SamplingPointID).BldgCat`
  - WaterType: `ThisItem.WaterType.Value`
  - Report: `ThisItem.ReportNumber`
  - Result badge: `ThisItem.OverallResult`
    - `Color`: `If(ThisItem.OverallResult = "Pass", Color.Green, ThisItem.OverallResult = "Fail", Color.Red, Color.Orange)`
- `OnSelect`: `Set(gSelectedRecord, ThisItem); Navigate(scrRecordDetail)`

---

## Step 4: Locations Screen (scrLocations)

### Layout
```
┌─────────────────────────────────────────────┐
│  [+ Add Sampling Point]                     │
├─────────────────────────────────────────────┤
│  [Search...] [Type ▼] [Bldg ▼] [Status ▼]  │
│  ☐ Show inactive                            │
├─────────────────────────────────────────────┤
│  ID │ Name │ Bldg │ Area │ Type │ Freq │ St │
│  ───┼──────┼──────┼──────┼──────┼──────┼─── │
│  ...                                        │
│                                             │
│  [NavBar]                                   │
└─────────────────────────────────────────────┘
```

### Gallery (`galLocations`)

**Items**:
```powerfx
SortByColumns(
    Filter(colLocations,
        (IsBlank(txtLocSearch.Text) ||
         Title in txtLocSearch.Text ||
         DisplayName in txtLocSearch.Text ||
         BldgCat in txtLocSearch.Text),
        (drpLocWT.Selected.Value = "All" || WaterType.Value = drpLocWT.Selected.Value),
        (drpLocStatus.Selected.Value = "All" || Status.Value = drpLocStatus.Selected.Value),
        (chkShowInactive.Value || Status.Value <> "Inactive")
    ),
    "Title", SortOrder.Ascending
)
```

**Template controls**:
- Status dropdown (inline edit):
  - `Items`: `StatusOpts`
  - `Default`: `LookUp(StatusOpts, Name = ThisItem.Status.Value)`
  - `OnChange`:
    ```powerfx
    Patch('WSP_Locations', ThisItem, {Status: {Value: Self.Selected.Name}});
    Refresh('WSP_Locations');
    ClearCollect(colLocations, 'WSP_Locations');
    Notify("Status updated", NotificationType.Success)
    ```

- Frequency dropdown (inline edit):
  - `Items`: `["Default","Weekly","Monthly","Quarterly","Annually","Nil"]`
  - `Default`: `ThisItem.Frequency.Value`
  - `OnChange`:
    ```powerfx
    Patch('WSP_Locations', ThisItem, {Frequency: {Value: Self.Selected.Value}});
    Refresh('WSP_Locations');
    ClearCollect(colLocations, 'WSP_Locations')
    ```

- Edit button → `Set(gEditLocation, ThisItem); Toggle(locFormVisible)`
- Delete button (admin only) → `If(gIsAdmin, Set(gDeleteTarget, ThisItem); Set(showDelDialog, true))`

### Add/Edit Form (toggle visibility)

Use an **Edit form** control connected to `WSP_Locations`:
- `DataSource`: `'WSP_Locations'`
- `Item`: `gEditLocation` (for edit) or `Defaults('WSP_Locations')` (for new)
- `OnSuccess`:
  ```powerfx
  Refresh('WSP_Locations');
  ClearCollect(colLocations, 'WSP_Locations');
  Set(locFormVisible, false);
  Notify("Location saved!", NotificationType.Success)
  ```

---

## Step 5: Parameters Screen (scrParameters)

### Gallery (`galParameters`)

**Items**:
```powerfx
SortByColumns(
    Filter(colParameters,
        (IsBlank(txtParamSearch.Text) ||
         DisplayName in txtParamSearch.Text ||
         Title in txtParamSearch.Text),
        (drpParamCat.Selected.Value = "All" || Category.Value = drpParamCat.Selected.Value)
    ),
    "DisplayName", SortOrder.Ascending
)
```

### Edit form with Limits sub-gallery

When editing a parameter, show a sub-gallery for limits by water type:

**Limits gallery** (`galLimits`):
- `Items`:
  ```powerfx
  AddColumns(WaterTypes, "CurrentLimit",
      Coalesce(
          LookUp(colLimits, ParamID = gEditParamID && WaterType = Key).LimitValue,
          ""
      )
  )
  ```
- Template: Label (water type name) + TextInput (limit value, Default = `ThisItem.CurrentLimit`)

**Save limits button**:
```powerfx
ForAll(galLimits.AllItems,
    If(!IsBlank(txtLimitInput.Text),
        With(
            {existing: LookUp(colLimits, ParamID = gEditParamID && WaterType = ThisRecord.Key)},
            If(IsBlank(existing),
                Patch('WSP_Limits', Defaults('WSP_Limits'), {
                    Title: gEditParamID & "_" & ThisRecord.Key,
                    ParamID: gEditParamID,
                    WaterType: ThisRecord.Key,
                    LimitValue: txtLimitInput.Text
                }),
                Patch(existing, {LimitValue: txtLimitInput.Text})
            )
        )
    )
);
Refresh('WSP_Limits');
ClearCollect(colLimits, 'WSP_Limits');
Notify("Limits saved", NotificationType.Success)
```

---

## Step 6: Add Record Screen (scrAddRecord)

This is the most complex screen. Layout:

```
┌─────────────────────────────────────────────┐
│  Water Type: [dropdown]    Date: [picker]   │
│  Sampling Type: [dropdown] Report#: [text]  │
│  Status: [dropdown]                         │
├─────────────────────────────────────────────┤
│  Sampling Points (gallery with checkboxes)  │
│  ┌─────────────────────────────────────┐    │
│  │ ☐ UG06-1F  UG06 1F Pantry          │    │
│  │ ☐ UG06-2F  UG06 2F Lab Sink        │    │
│  └─────────────────────────────────────┘    │
├─────────────────────────────────────────────┤
│  Test Results (gallery)                     │
│  ┌─────────────────────────────────────┐    │
│  │ ☑ pH        6.5-8.5 pH  [7.2    ]  │    │
│  │ ☑ Turbidity 0.5 NTU   [0.3    ]   │    │
│  │ ☐ HPC       500 CFU/mL             │    │
│  └─────────────────────────────────────┘    │
├─────────────────────────────────────────────┤
│  Corrective Action: [text]                  │
│  Remarks: [text]                            │
│  [Save Record]  [Clear]                     │
│  [NavBar]                                   │
└─────────────────────────────────────────────┘
```

### Sampling Points Gallery (`galPoints`)

- `Items`:
  ```powerfx
  SortByColumns(
      Filter(colLocations,
          WaterType.Value = drpWaterType.Selected.Name,
          Status.Value = "Active" || Status.Value = "active"
      ),
      "BldgCat", SortOrder.Ascending, "DisplayName", SortOrder.Ascending
  )
  ```
- Template: `chkSelected` (checkbox), labels for ID/Name/Bldg

### Parameter Input Gallery (`galParams`)

- `Items`: `colParameters`
- Template controls:
  - `chkTested` — Checkbox
  - `chkBelowRL` — Checkbox (visible when `chkTested && ThisItem.ValueType <> "Detected/Not Detected"`)
  - `txtValue` — Text input, Format = `TextFormat.Number`
    - `Visible`: `chkTested && !chkBelowRL && ThisItem.ValueType <> "Detected/Not Detected"`
  - `drpDN` — Dropdown: `Items = ["Detected","Not Detected"]`
    - `Visible`: `chkTested && ThisItem.ValueType = "Detected/Not Detected"`
  - Limit hint label: 
    ```powerfx
    With({lim: LookUp(colLimits, ParamID = ThisItem.Title && WaterType = drpWaterType.Selected.Key)},
        If(!IsBlank(lim), lim.LimitValue, ThisItem.ReferenceLevel)
    )
    ```

### Save Button

```powerfx
// Validate
If(
    IsBlank(drpWaterType.Selected),
    Notify("Select water type", NotificationType.Error),
    
    CountRows(Filter(galPoints.AllItems, chkSelected.Value)) = 0,
    Notify("Select at least one sampling point", NotificationType.Error),

    // Build TestResults JSON object
    Set(varTestResults,
        Concat(
            Filter(galParams.AllItems, chkTested.Value),
            """" & ThisItem.Title & """:" &
            If(ThisItem.ValueType = "Detected/Not Detected",
                """" & drpDN.Selected.Value & """",
                If(chkBelowRL.Value,
                    """b"":true",  // below RL shorthand — not valid JSON alone
                    Text(Value(txtValue.Text))
                )
            ) & ",",
            ""
        )
    );
    // Wrap in braces and clean trailing comma
    Set(varTestResultsJSON, "{" & Left(varTestResults, Len(varTestResults)-1) & "}");

    // Create one record per selected point
    ForAll(
        Filter(galPoints.AllItems, chkSelected.Value),
        Patch('WSP_Records', Defaults('WSP_Records'), {
            Title: Text(Now(), "yyyymmddhhmmss") & Text(Round(Rand()*10000, 0)),
            SamplingPointID: ThisRecord.Title,
            WaterType: {Value: drpWaterType.Selected.Key},
            SamplingDate: dteSampling.SelectedDate,
            SamplingType: {Value: drpSamplingType.Selected.Value},
            ReportNumber: txtReport.Text,
            Status: {Value: drpStatus.Selected.Value},
            CorrectiveAction: txtCA.Text,
            Remarks: txtRemarks.Text,
            TestResultsJSON: varTestResultsJSON,
            OverallResult: "Check"  // computed later
        })
    );

    Refresh('WSP_Records');
    ClearCollect(colRecords, Sort('WSP_Records', SamplingDate, SortOrder.Descending));
    Notify("Record(s) saved!", NotificationType.Success);
    Navigate(scrRecords)
)
```

---

## Step 7: Records Screen (scrRecords)

### Gallery (`galRecords`)

**Items**:
```powerfx
SortByColumns(
    Filter(colRecords,
        (IsBlank(txtRecSearch.Text) ||
         SamplingPointID in txtRecSearch.Text ||
         ReportNumber in txtRecSearch.Text),
        (drpRecWT.Selected.Value = "All" || WaterType.Value = drpRecWT.Selected.Value),
        (drpRecResult.Selected.Value = "All" || OverallResult = drpRecResult.Selected.Value)
    ),
    "SamplingDate", SortOrder.Descending
)
```

**Template**:
- Date: `Text(ThisItem.SamplingDate, "dd mmm yyyy")`
- Point: `ThisItem.SamplingPointID`
- Building: `LookUp(colLocations, Title = ThisItem.SamplingPointID).BldgCat`
- WaterType: `ThisItem.WaterType.Value`
- Report: `ThisItem.ReportNumber`
- Result badge: `ThisItem.OverallResult`
- `OnSelect`: `Set(gSelectedRecord, ThisItem); Navigate(scrRecordDetail)`

---

## Step 8: Record Detail Screen (scrRecordDetail)

### Layout
```
┌─────────────────────────────────────────────┐
│  ← Back    [Edit] [Delete]                  │
├─────────────────────────────────────────────┤
│  Sampling Date: 04 Sep 2026                 │
│  Water Type: Potable Water                  │
│  Building: UG06    Area: Pantry             │
│  Report #: 5001    Status: Pass             │
│  Overall: ✅ Pass                           │
├─────────────────────────────────────────────┤
│  Test Results:                              │
│  ┌─────────────────────────────────────┐    │
│  │ Parameter │ Value │ Unit │ Limit │ R │    │
│  │ pH        │ 7.2   │ pH   │6.5-8.5│ ✅│    │
│  │ Turbidity │ 0.3   │ NTU  │ ≤ 0.5 │ ✅│    │
│  │ HPC       │ <RL   │ CFU  │ ≤ 500 │ ✅│    │
│  └─────────────────────────────────────┘    │
│                                             │
│  [NavBar]                                   │
└─────────────────────────────────────────────┘
```

### OnVisible
```powerfx
Set(rec, gSelectedRecord);
Set(loc, LookUp(colLocations, Title = rec.SamplingPointID))
```

### Test Results Gallery (`galTestResults`)

Since TestResultsJSON is a text string, we need to parse it into a collection:

```powerfx
// OnVisible — parse JSON into a displayable collection
Clear(colTestDisplay);
If(!IsBlank(rec.TestResultsJSON) && rec.TestResultsJSON <> "{}",
    // Use ParseJSON (Power Fx limited) — for full parsing use a flow
    // Simplified: show raw JSON in a label for now
    // Full implementation requires Power Automate flow to parse
    Notify("Test results loaded", NotificationType.Information)
)
```

> **Practical approach**: For the initial build, display TestResultsJSON in a **Rich Text Label** with formatted text. Later, add a Power Automate flow that parses JSON and writes individual test results to a junction list.

### Edit button — DisplayMode
```powerfx
If(
    gIsAdmin || DateDiff(rec.Created, Now(), TimeUnit.Hours) < 24,
    DisplayMode.Edit,
    DisplayMode.Disabled
)
```

### Delete button
```powerfx
If(gIsAdmin,
    Set(gDeleteTarget, rec);
    Set(showDelDialog, true),
    Notify("Admin access required", NotificationType.Error)
)
```

---

## Step 9: Schedule Screen (scrSchedule)

### OnVisible — Compute schedule
```powerfx
Clear(colSchedule);
ForAll(
    Filter(colLocations, Status.Value = "Active" || Status.Value = "active"),
    With(
        {
            loc: ThisRecord,
            lastRec: First(Sort(Filter(colRecords, SamplingPointID = ThisRecord.Title), SamplingDate, SortOrder.Descending)),
            freqDays: If(
                !IsBlank(ThisRecord.Frequency.Value) && ThisRecord.Frequency.Value <> "Default",
                LookUp(FreqOpts, Name = ThisRecord.Frequency.Value).Days,
                30
            )
        },
        Collect(colSchedule, {
            PointID: loc.Title,
            PointName: loc.DisplayName,
            Bldg: loc.BldgCat,
            WaterType: loc.WaterType.Value,
            Frequency: loc.Frequency.Value,
            LastDate: If(!IsBlank(lastRec), lastRec.SamplingDate, Blank()),
            DueDate: If(
                !IsBlank(lastRec),
                DateAdd(lastRec.SamplingDate, freqDays, TimeUnit.Days),
                Date(Year(Today()), Month(Today()) + 1, 0)
            ),
            DaysUntil: If(
                !IsBlank(lastRec),
                DateDiff(Today(), DateAdd(lastRec.SamplingDate, freqDays, TimeUnit.Days)),
                0
            )
        })
    )
);
// Add status column
ClearCollect(colScheduleFull,
    AddColumns(colSchedule, "SchedStatus",
        If(DaysUntil < 0, "overdue",
           DueDate <= Date(Year(Today()), Month(Today()) + 1, 0), "this",
           DueDate <= Date(Year(Today()), Month(Today()) + 2, 0), "next",
           "future"
        )
    )
)
```

### Stats labels
```powerfx
Set(scOver, CountRows(Filter(colScheduleFull, SchedStatus = "overdue")));
Set(scThis, CountRows(Filter(colScheduleFull, SchedStatus = "this")));
Set(scNext, CountRows(Filter(colScheduleFull, SchedStatus = "next")));
Set(scFut,  CountRows(Filter(colScheduleFull, SchedStatus = "future")))
```

### Schedule gallery
- `Items`: `Filter(colScheduleFull, SchedStatus = schedMode)` (toggled by buttons)
- Template: Status badge, PointName, Bldg, WaterType, Frequency, LastDate, DueDate, DaysUntil

---

## Step 10: Admin Mode

### Admin toggle button (in header)
```powerfx
If(!gIsAdmin,
    // Show password dialog
    Set(showAdminDialog, true),
    // Disable admin
    Set(gIsAdmin, false);
    Notify("Admin mode disabled", NotificationType.Success)
)
```

### Admin dialog — Submit button
```powerfx
// Simple check (no SHA-256 in Power Fx — use plain text or Azure AD)
If(
    txtAdminPassword.Text = "your-password-here",  // TODO: use flow or Azure AD
    Set(gIsAdmin, true);
    Set(showAdminDialog, false);
    Notify("Admin mode enabled", NotificationType.Success),
    Notify("Incorrect password", NotificationType.Error)
)
```

> **Production**: Replace with Azure AD group check:
> ```powerfx
> Set(gIsAdmin, "HSEO-Admins" in gCurrentUser.Groups)
> ```

---

## Step 11: Delete Confirmation Dialog

Add a **Container** (overlay) on each screen that has delete:

```
┌──────────────────────────────┐
│  ⚠️ Confirm Delete           │
│  Are you sure?               │
│  Reason: [_______________]   │
│  [Cancel]  [Delete]          │
└──────────────────────────────┘
```

**Delete button**:
```powerfx
If(IsBlank(txtDelReason.Text),
    Notify("Please provide a reason for deletion", NotificationType.Error),
    Remove('WSP_Records', gDeleteTarget);
    Refresh('WSP_Records');
    ClearCollect(colRecords, Sort('WSP_Records', SamplingDate, SortOrder.Descending));
    Set(showDelDialog, false);
    Notify("Record deleted", NotificationType.Success);
    Navigate(scrRecords)
)
```

---

## Step 12: Testing Checklist

- [ ] App.OnStart loads all 6 collections
- [ ] Dashboard shows correct stats for month/year/all
- [ ] Locations: add, edit, change status, change frequency
- [ ] Parameters: view all 18, edit limits
- [ ] Add Record: select water type → points filter → check params → save
- [ ] Records: search, filter by type/result, click to detail
- [ ] Detail: shows all fields, edit within 24h, delete (admin)
- [ ] Schedule: overdue/this/next/future counts correct
- [ ] Admin: toggle on/off, delete buttons appear
- [ ] Nav bar: all 6 screens navigate correctly

---

## Step 13: Future Enhancements

1. **Power Automate flow** for JSON parsing → compute OverallResult on save
2. **Power Automate flow** for Excel import/export
3. **Azure AD groups** for admin detection
4. **Push notifications** for overdue sampling points
5. **PDF export** of schedule via flow
6. **Offline mode** — enable in app settings
