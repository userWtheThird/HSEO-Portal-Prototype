# ══════════════════════════════════════════════════════════════
# Water Sanitation Program — SharePoint List Provisioning Script
# ══════════════════════════════════════════════════════════════
# Requires: PnP.PowerShell module in PowerShell 7+
# Install:  pwsh -Command "Install-Module PnP.PowerShell -Scope CurrentUser"
#
# Usage:
#   pwsh -File .\provision-water-tracker-sp.ps1
#   (or)  pwsh -File .\provision-water-tracker-sp.ps1 -SiteUrl "https://..."
#
# A browser window will open for you to sign in with your Microsoft account.
# ══════════════════════════════════════════════════════════════

param(
    [string]$SiteUrl = "https://gohkust.sharepoint.com/sites/HSEO/fieldteam/water_sanitation_program"
)

# ── Connect ──────────────────────────────────────────────────
Write-Host "`n════ Connecting to SharePoint..." -ForegroundColor Cyan
Write-Host "  Site: $SiteUrl" -ForegroundColor DarkCyan
Connect-PnPOnline -Url $SiteUrl -Interactive
$web = Get-PnPWeb
Write-Host "  Connected to: $($web.Title)" -ForegroundColor Green

# ══════════════════════════════════════════════════════════════
# 1. WSP_Locations
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Locations..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Locations" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Locations already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Locations" -Url "Lists/WSP_Locations" -Template GenericList
    Write-Host "  Created WSP_Locations" -ForegroundColor Green
}

# Add fields (skip if exists)
$fields = @{
    "DisplayName"   = @{ Type = "Text";    Required = $true }
    "WaterType"     = @{ Type = "Choice";  Required = $true; Choices = @("Drinking Fountain","Swimming Pool","Dental Water","Decorative Fountain","Potable Water"); Default = "Drinking Fountain" }
    "BldgCat"       = @{ Type = "Text";    Required = $true }
    "Area"          = @{ Type = "Text";    Required = $false }
    "AreaLink"      = @{ Type = "URL";     Required = $false }
    "Frequency"     = @{ Type = "Choice";  Required = $false; Choices = @("Default","Weekly","Monthly","Quarterly","Annually","Nil"); Default = "Default" }
    "SampleMonths"  = @{ Type = "Note";    Required = $false }
    "OneOff"        = @{ Type = "Boolean"; Required = $false; Default = "0" }
    "Status"        = @{ Type = "Choice";  Required = $false; Choices = @("Active","Out of Order","Renovating","Inactive"); Default = "Active" }
}

foreach ($f in $fields.GetEnumerator()) {
    $existing = Get-PnPField -List "WSP_Locations" -Identity $f.Key -ErrorAction SilentlyContinue
    if ($existing) { continue }
    $opts = @{
        List     = "WSP_Locations"
        Identity = $f.Key
        Type     = $f.Value.Type
    }
    if ($f.Value.Type -eq "Choice") {
        $opts["Choices"] = $f.Value.Choices
        if ($f.Value.Default) { $opts["DefaultValue"] = $f.Value.Default }
    }
    if ($f.Value.Type -eq "Boolean" -and $f.Value.Default) {
        $opts["DefaultValue"] = $f.Value.Default
    }
    Add-PnPField @opts -DisplayName $f.Key | Out-Null
    if ($f.Value.Required) {
        Set-PnPField -List "WSP_Locations" -Identity $f.Key -Values @{ Required = $true } | Out-Null
    }
    Write-Host "  + Field: $($f.Key) ($($f.Value.Type))" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 2. WSP_Parameters
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Parameters..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Parameters" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Parameters already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Parameters" -Url "Lists/WSP_Parameters" -Template GenericList
    Write-Host "  Created WSP_Parameters" -ForegroundColor Green
}

$fields = @{
    "DisplayName"     = @{ Type = "Text";    Required = $true }
    "Category"        = @{ Type = "Choice";  Required = $false; Choices = @("Physical","Microbiological","Specific Pathogen","Inorganic","Metals","Chemical","Other") }
    "Unit"            = @{ Type = "Text";    Required = $true }
    "ReportingLevel"  = @{ Type = "Number";  Required = $false }
    "ReferenceLevel"  = @{ Type = "Text";    Required = $false }
    "ValueType"       = @{ Type = "Choice";  Required = $false; Choices = @("Decimal","Integer","Detected/Not Detected"); Default = "Decimal" }
    "IsStrict"        = @{ Type = "Boolean"; Required = $false; Default = "0" }
    "IsBuiltIn"       = @{ Type = "Boolean"; Required = $false; Default = "1" }
}

foreach ($f in $fields.GetEnumerator()) {
    $existing = Get-PnPField -List "WSP_Parameters" -Identity $f.Key -ErrorAction SilentlyContinue
    if ($existing) { continue }
    $opts = @{
        List     = "WSP_Parameters"
        Identity = $f.Key
        Type     = $f.Value.Type
    }
    if ($f.Value.Type -eq "Choice") {
        $opts["Choices"] = $f.Value.Choices
        if ($f.Value.Default) { $opts["DefaultValue"] = $f.Value.Default }
    }
    if ($f.Value.Type -eq "Boolean" -and $f.Value.Default) {
        $opts["DefaultValue"] = $f.Value.Default
    }
    Add-PnPField @opts -DisplayName $f.Key | Out-Null
    if ($f.Value.Required) {
        Set-PnPField -List "WSP_Parameters" -Identity $f.Key -Values @{ Required = $true } | Out-Null
    }
    Write-Host "  + Field: $($f.Key) ($($f.Value.Type))" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 3. WSP_Limits
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Limits..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Limits" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Limits already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Limits" -Url "Lists/WSP_Limits" -Template GenericList
    Write-Host "  Created WSP_Limits" -ForegroundColor Green
}

$fields = @{
    "ParamID"   = @{ Type = "Text"; Required = $true }
    "WaterType" = @{ Type = "Choice"; Required = $true; Choices = @("DRINKING","SPW","DENTAL","FOUNTAIN","POTABLE") }
    "LimitValue"= @{ Type = "Text"; Required = $true }
}

foreach ($f in $fields.GetEnumerator()) {
    $existing = Get-PnPField -List "WSP_Limits" -Identity $f.Key -ErrorAction SilentlyContinue
    if ($existing) { continue }
    $opts = @{ List = "WSP_Limits"; Identity = $f.Key; Type = $f.Value.Type }
    if ($f.Value.Type -eq "Choice") { $opts["Choices"] = $f.Value.Choices }
    Add-PnPField @opts -DisplayName $f.Key | Out-Null
    if ($f.Value.Required) {
        Set-PnPField -List "WSP_Limits" -Identity $f.Key -Values @{ Required = $true } | Out-Null
    }
    Write-Host "  + Field: $($f.Key) ($($f.Value.Type))" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 4. WSP_Records
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Records..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Records" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Records already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Records" -Url "Lists/WSP_Records" -Template GenericList
    # Enable attachments
    Set-PnPList -Identity "WSP_Records" -EnableAttachments $true
    Write-Host "  Created WSP_Records (attachments enabled)" -ForegroundColor Green
}

$fields = @{
    "SamplingPointID" = @{ Type = "Text";   Required = $true }
    "WaterType"       = @{ Type = "Choice"; Required = $true; Choices = @("DRINKING","SPW","DENTAL","FOUNTAIN","POTABLE") }
    "SamplingDate"    = @{ Type = "DateTime"; Required = $true }
    "SamplingType"    = @{ Type = "Choice"; Required = $false; Choices = @("Scheduled","Re-sampling","Investigation","One-time"); Default = "Scheduled" }
    "ReportNumber"    = @{ Type = "Text";   Required = $false }
    "Status"          = @{ Type = "Choice"; Required = $false; Choices = @("Pass","Failed - Re-sampling Required"); Default = "Pass" }
    "CorrectiveAction"= @{ Type = "Note";   Required = $false }
    "Remarks"         = @{ Type = "Note";   Required = $false }
    "TestResultsJSON" = @{ Type = "Note";   Required = $false }
    "OverallResult"   = @{ Type = "Text";   Required = $false }
}

foreach ($f in $fields.GetEnumerator()) {
    $existing = Get-PnPField -List "WSP_Records" -Identity $f.Key -ErrorAction SilentlyContinue
    if ($existing) { continue }
    $opts = @{ List = "WSP_Records"; Identity = $f.Key; Type = $f.Value.Type }
    if ($f.Value.Type -eq "Choice") {
        $opts["Choices"] = $f.Value.Choices
        if ($f.Value.Default) { $opts["DefaultValue"] = $f.Value.Default }
    }
    if ($f.Value.Type -eq "DateTime") {
        $opts["Type"] = "DateTime"
    }
    Add-PnPField @opts -DisplayName $f.Key | Out-Null
    if ($f.Value.Required) {
        Set-PnPField -List "WSP_Records" -Identity $f.Key -Values @{ Required = $true } | Out-Null
    }
    Write-Host "  + Field: $($f.Key) ($($f.Value.Type))" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 5. WSP_Presets
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Presets..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Presets" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Presets already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Presets" -Url "Lists/WSP_Presets" -Template GenericList
    Write-Host "  Created WSP_Presets" -ForegroundColor Green
}

$existing = Get-PnPField -List "WSP_Presets" -Identity "ParamIDs" -ErrorAction SilentlyContinue
if (-not $existing) {
    Add-PnPField -List "WSP_Presets" -Identity "ParamIDs" -Type "Note" -DisplayName "ParamIDs" | Out-Null
    Write-Host "  + Field: ParamIDs (Note)" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 6. WSP_Settings
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Creating WSP_Settings..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Settings" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Settings already exists — skipping creation" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Settings" -Url "Lists/WSP_Settings" -Template GenericList
    Write-Host "  Created WSP_Settings" -ForegroundColor Green
}

$existing = Get-PnPField -List "WSP_Settings" -Identity "Value" -ErrorAction SilentlyContinue
if (-not $existing) {
    Add-PnPField -List "WSP_Settings" -Identity "Value" -Type "Note" -DisplayName "Value" | Out-Null
    Write-Host "  + Field: Value (Note)" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# SEED DATA: 18 Built-in Parameters
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Seeding 18 built-in parameters..." -ForegroundColor Yellow

$params = @(
    @{ Title="pH";    DisplayName="pH";               Category="Physical";            Unit="pH unit";     ReportingLevel=0.1;  ReferenceLevel="6.5-8.5"; ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="TURB";  DisplayName="Turbidity";        Category="Physical";            Unit="NTU";         ReportingLevel=0.2;  ReferenceLevel="0.5";   ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="TEMP";  DisplayName="Temperature";      Category="Physical";            Unit=[char]0x00B0+"C"; ReportingLevel=0.1; ReferenceLevel="25";   ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="HPC";   DisplayName="HPC";              Category="Microbiological";     Unit="CFU/mL";      ReportingLevel=1;    ReferenceLevel="500";   ValueType="Integer";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="ECOLI"; DisplayName="E. coli";          Category="Microbiological";     Unit="CFU/100mL";   ReportingLevel=1;    ReferenceLevel="0";     ValueType="Integer";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="TC";    DisplayName="Total Coliform";   Category="Microbiological";     Unit="CFU/100mL";   ReportingLevel=1;    ReferenceLevel="0";     ValueType="Integer";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="LEG";   DisplayName="Legionella";       Category="Specific Pathogen";   Unit="CFU/mL";      ReportingLevel=10;   ReferenceLevel="10";    ValueType="Integer";               IsStrict=1; IsBuiltIn=1 }
    @{ Title="VC";    DisplayName="Vibrio cholerae";  Category="Specific Pathogen";   Unit="per 100mL";   ReportingLevel=1;    ReferenceLevel="0";     ValueType="Detected/Not Detected";  IsStrict=0; IsBuiltIn=1 }
    @{ Title="PB";    DisplayName="Lead";             Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=5;  ReferenceLevel="10";  ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="CU";    DisplayName="Copper";           Category="Metals";              Unit="mg/L";        ReportingLevel=0.05; ReferenceLevel="1";     ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="NI";    DisplayName="Nickel";           Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=1;  ReferenceLevel="70";  ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="SB";    DisplayName="Antimony";         Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=2.5; ReferenceLevel="10"; ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="AS";    DisplayName="Arsenic";          Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=2.5; ReferenceLevel="10"; ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="CD";    DisplayName="Cadmium";          Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=2.5; ReferenceLevel="3";  ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="CR";    DisplayName="Chromium";         Category="Metals";              Unit=[char]0x00B5+"g/L"; ReportingLevel=0.25; ReferenceLevel="50"; ValueType="Decimal";              IsStrict=0; IsBuiltIn=1 }
    @{ Title="ZN";    DisplayName="Zinc";             Category="Metals";              Unit="mg/L";        ReportingLevel=0.1;  ReferenceLevel="3";     ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="F";     DisplayName="Fluoride";         Category="Chemical";            Unit="mg/L";        ReportingLevel=0.2;  ReferenceLevel="1.5";   ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="N";     DisplayName="Nitrate";          Category="Chemical";            Unit="mg/L";        ReportingLevel=2.2;  ReferenceLevel="10";    ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
    @{ Title="S";     DisplayName="Sulfate";          Category="Chemical";            Unit="mg/L";        ReportingLevel=5;    ReferenceLevel="250";   ValueType="Decimal";               IsStrict=0; IsBuiltIn=1 }
)

$paramCount = 0
foreach ($p in $params) {
    $existing = Get-PnPListItem -List "WSP_Parameters" -PageSize 5000 | Where-Object { $_["Title"] -eq $p.Title }
    if ($existing) {
        Write-Host "  - $($p.Title) already exists — skipping" -ForegroundColor DarkYellow
        continue
    }
    Add-PnPListItem -List "WSP_Parameters" -Values $p | Out-Null
    $paramCount++
    Write-Host "  + $($p.Title): $($p.DisplayName)" -ForegroundColor DarkGreen
}
Write-Host "  Seeded $paramCount parameters" -ForegroundColor Green

# ══════════════════════════════════════════════════════════════
# SEED DATA: Limits by Water Type
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Seeding limits by water type..." -ForegroundColor Yellow

$limits = @(
    # Drinking Fountain (DRINKING) — 18 limits
    @{ ParamID="pH";    WaterType="DRINKING"; LimitValue="6.5-8.5" }
    @{ ParamID="TURB";  WaterType="DRINKING"; LimitValue="0.5" }
    @{ ParamID="TEMP";  WaterType="DRINKING"; LimitValue="25" }
    @{ ParamID="HPC";   WaterType="DRINKING"; LimitValue="500" }
    @{ ParamID="ECOLI"; WaterType="DRINKING"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="DRINKING"; LimitValue="0" }
    @{ ParamID="LEG";   WaterType="DRINKING"; LimitValue="10" }
    @{ ParamID="PB";    WaterType="DRINKING"; LimitValue="10" }
    @{ ParamID="CU";    WaterType="DRINKING"; LimitValue="1" }
    @{ ParamID="NI";    WaterType="DRINKING"; LimitValue="70" }
    @{ ParamID="SB";    WaterType="DRINKING"; LimitValue="10" }
    @{ ParamID="AS";    WaterType="DRINKING"; LimitValue="10" }
    @{ ParamID="CD";    WaterType="DRINKING"; LimitValue="3" }
    @{ ParamID="CR";    WaterType="DRINKING"; LimitValue="50" }
    @{ ParamID="ZN";    WaterType="DRINKING"; LimitValue="3" }
    @{ ParamID="F";     WaterType="DRINKING"; LimitValue="1.5" }
    @{ ParamID="N";     WaterType="DRINKING"; LimitValue="10" }
    @{ ParamID="S";     WaterType="DRINKING"; LimitValue="250" }
    # Swimming Pool (SPW) — 8 limits
    @{ ParamID="pH";    WaterType="SPW"; LimitValue="7.2-7.8" }
    @{ ParamID="TURB";  WaterType="SPW"; LimitValue="5" }
    @{ ParamID="TEMP";  WaterType="SPW"; LimitValue="30" }
    @{ ParamID="HPC";   WaterType="SPW"; LimitValue="200" }
    @{ ParamID="ECOLI"; WaterType="SPW"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="SPW"; LimitValue="0" }
    @{ ParamID="LEG";   WaterType="SPW"; LimitValue="10" }
    @{ ParamID="VC";    WaterType="SPW"; LimitValue="0" }
    # Dental Water (DENTAL) — 8 limits
    @{ ParamID="HPC";   WaterType="DENTAL"; LimitValue="200" }
    @{ ParamID="ECOLI"; WaterType="DENTAL"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="DENTAL"; LimitValue="0" }
    @{ ParamID="LEG";   WaterType="DENTAL"; LimitValue="10" }
    @{ ParamID="PB";    WaterType="DENTAL"; LimitValue="10" }
    @{ ParamID="CU";    WaterType="DENTAL"; LimitValue="1" }
    @{ ParamID="F";     WaterType="DENTAL"; LimitValue="1.5" }
    @{ ParamID="N";     WaterType="DENTAL"; LimitValue="10" }
    # Decorative Fountain (FOUNTAIN) — 4 limits
    @{ ParamID="pH";    WaterType="FOUNTAIN"; LimitValue="6.5-9.0" }
    @{ ParamID="TURB";  WaterType="FOUNTAIN"; LimitValue="0.5" }
    @{ ParamID="LEG";   WaterType="FOUNTAIN"; LimitValue="10" }
    @{ ParamID="HPC";   WaterType="FOUNTAIN"; LimitValue="1000" }
    # Potable Water (POTABLE) — 10 limits
    @{ ParamID="pH";    WaterType="POTABLE"; LimitValue="6.5-8.5" }
    @{ ParamID="TURB";  WaterType="POTABLE"; LimitValue="0.5" }
    @{ ParamID="HPC";   WaterType="POTABLE"; LimitValue="500" }
    @{ ParamID="ECOLI"; WaterType="POTABLE"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="POTABLE"; LimitValue="0" }
    @{ ParamID="PB";    WaterType="POTABLE"; LimitValue="10" }
    @{ ParamID="CU";    WaterType="POTABLE"; LimitValue="1" }
    @{ ParamID="F";     WaterType="POTABLE"; LimitValue="1.5" }
    @{ ParamID="N";     WaterType="POTABLE"; LimitValue="10" }
    @{ ParamID="S";     WaterType="POTABLE"; LimitValue="250" }
)

$limitCount = 0
foreach ($l in $limits) {
    $title = "$($l.ParamID)_$($l.WaterType)"
    $existing = Get-PnPListItem -List "WSP_Limits" -PageSize 5000 | Where-Object { $_["Title"] -eq $title }
    if ($existing) {
        continue
    }
    $values = @{ Title = $title } + $l
    Add-PnPListItem -List "WSP_Limits" -Values $values | Out-Null
    $limitCount++
}
Write-Host "  Seeded $limitCount limits" -ForegroundColor Green

# ══════════════════════════════════════════════════════════════
# SEED DATA: Settings
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Seeding settings..." -ForegroundColor Yellow

$settings = @(
    @{ Title = "Theme";     Value = "light" }
    @{ Title = "AdminHash"; Value = "5c9ac9b321c335ce1ffe5e40dbfa38723ac83b3f33dbbaf221a525da037d5e01" }
)

foreach ($s in $settings) {
    $existing = Get-PnPListItem -List "WSP_Settings" -PageSize 5000 | Where-Object { $_["Title"] -eq $s.Title }
    if ($existing) {
        Write-Host "  - $($s.Title) already exists — skipping" -ForegroundColor DarkYellow
        continue
    }
    Add-PnPListItem -List "WSP_Settings" -Values $s | Out-Null
    Write-Host "  + $($s.Title) = $($s.Value)" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# DONE
# ══════════════════════════════════════════════════════════════
Write-Host "`n═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  All done!" -ForegroundColor Green
Write-Host "  Lists created: WSP_Locations, WSP_Parameters, WSP_Limits, WSP_Records, WSP_Presets, WSP_Settings" -ForegroundColor Cyan
Write-Host "  Parameters:    18 built-in seeded" -ForegroundColor Cyan
Write-Host "  Limits:        48 parameter-water-type limits seeded" -ForegroundColor Cyan
Write-Host "  Settings:      Theme + AdminHash seeded" -ForegroundColor Cyan
Write-Host ""
Write-Host "  Next step: Open Power Apps Studio → Create canvas app → Add these 6 lists as data sources" -ForegroundColor Yellow
Write-Host "═══════════════════════════════════════════════════`n" -ForegroundColor Cyan

Disconnect-PnPOnline
