# ══════════════════════════════════════════════════════════════
# Water Tracker — Fix Script
# Adds missing columns to existing HTML-app lists,
# creates WSP_Limits and WSP_Presets, seeds data.
# ══════════════════════════════════════════════════════════════

param(
    [string]$SiteUrl = "https://gohkust.sharepoint.com/sites/HSEO/fieldteam/water_sanitation_program"
)

# Load PnP module
Import-Module PnP.PowerShell -ErrorAction Stop
Write-Host "  PnP.PowerShell loaded: $(Get-Module PnP.PowerShell | Select-Object -ExpandProperty Version)" -ForegroundColor DarkCyan

Write-Host "`n════ Connecting..." -ForegroundColor Cyan
Write-Host "  Site: $SiteUrl" -ForegroundColor DarkCyan
Write-Host "  A browser will open — sign in with your HKUST account." -ForegroundColor Yellow
Connect-PnPOnline -Url $SiteUrl -Interactive -ClientId "31359c7f-bd7e-475c-86db-1d3e8a362658"
$web = Get-PnPWeb
Write-Host "  Connected: $($web.Title)" -ForegroundColor Green

# Helper: add field if not exists
function Add-FieldIfMissing {
    param($List, $Name, $Type, $Required = $false, $Choices, $Default, $DisplayName)
    $existing = Get-PnPField -List $List -Identity $Name -ErrorAction SilentlyContinue
    if ($existing) { Write-Host "    - $Name already exists" -ForegroundColor DarkYellow; return }
    $opts = @{ List = $List; Identity = $Name; Type = $Type }
    if ($DisplayName) { $opts["DisplayName"] = $DisplayName }
    if ($Type -eq "Choice" -and $Choices) {
        $opts["Choices"] = $Choices
        if ($Default) { $opts["DefaultValue"] = $Default }
    }
    if ($Type -eq "Boolean" -and $Default) { $opts["DefaultValue"] = $Default }
    Add-PnPField @opts | Out-Null
    if ($Required) { Set-PnPField -List $List -Identity $Name -Values @{ Required = $true } | Out-Null }
    Write-Host "    + $Name ($Type)" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
# 1. WSP_Locations — add missing columns
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Locations — adding missing columns..." -ForegroundColor Yellow

Add-FieldIfMissing -List "WSP_Locations" -Name "DisplayName" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Locations" -Name "WaterType" -Type "Choice" -Required $true `
    -Choices @("Drinking Fountain","Swimming Pool","Dental Water","Decorative Fountain","Potable Water") -Default "Drinking Fountain"
Add-FieldIfMissing -List "WSP_Locations" -Name "BldgCat" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Locations" -Name "Area" -Type "Text"
Add-FieldIfMissing -List "WSP_Locations" -Name "AreaLink" -Type "URL"
Add-FieldIfMissing -List "WSP_Locations" -Name "Frequency" -Type "Choice" `
    -Choices @("Default","Weekly","Monthly","Quarterly","Annually","Nil") -Default "Default"
Add-FieldIfMissing -List "WSP_Locations" -Name "SampleMonths" -Type "Note"
Add-FieldIfMissing -List "WSP_Locations" -Name "OneOff" -Type "Boolean" -Default "0"
Add-FieldIfMissing -List "WSP_Locations" -Name "Status" -Type "Choice" `
    -Choices @("Active","Out of Order","Renovating","Inactive") -Default "Active"

# ══════════════════════════════════════════════════════════════
# 2. WSP_Parameters — add missing columns
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Parameters — adding missing columns..." -ForegroundColor Yellow

Add-FieldIfMissing -List "WSP_Parameters" -Name "DisplayName" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Parameters" -Name "Category" -Type "Choice" `
    -Choices @("Physical","Microbiological","Specific Pathogen","Inorganic","Metals","Chemical","Other")
Add-FieldIfMissing -List "WSP_Parameters" -Name "Unit" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Parameters" -Name "ReportingLevel" -Type "Number"
Add-FieldIfMissing -List "WSP_Parameters" -Name "ReferenceLevel" -Type "Text"
Add-FieldIfMissing -List "WSP_Parameters" -Name "ValueType" -Type "Choice" `
    -Choices @("Decimal","Integer","Detected/Not Detected") -Default "Decimal"
Add-FieldIfMissing -List "WSP_Parameters" -Name "IsStrict" -Type "Boolean" -Default "0"
Add-FieldIfMissing -List "WSP_Parameters" -Name "IsBuiltIn" -Type "Boolean" -Default "1"

# ══════════════════════════════════════════════════════════════
# 3. WSP_Records — add missing columns
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Records — adding missing columns..." -ForegroundColor Yellow

# Enable attachments
$list = Get-PnPList -Identity "WSP_Records"
if (-not $list.EnableAttachments) {
    Set-PnPList -Identity "WSP_Records" -EnableAttachments $true
    Write-Host "    + Attachments enabled" -ForegroundColor DarkGreen
}

Add-FieldIfMissing -List "WSP_Records" -Name "SamplingPointID" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Records" -Name "WaterType" -Type "Choice" -Required $true `
    -Choices @("DRINKING","SPW","DENTAL","FOUNTAIN","POTABLE")
Add-FieldIfMissing -List "WSP_Records" -Name "SamplingDate" -Type "DateTime" -Required $true
Add-FieldIfMissing -List "WSP_Records" -Name "SamplingType" -Type "Choice" `
    -Choices @("Scheduled","Re-sampling","Investigation","One-time") -Default "Scheduled"
Add-FieldIfMissing -List "WSP_Records" -Name "ReportNumber" -Type "Text"
Add-FieldIfMissing -List "WSP_Records" -Name "Status" -Type "Choice" `
    -Choices @("Pass","Failed - Re-sampling Required") -Default "Pass"
Add-FieldIfMissing -List "WSP_Records" -Name "CorrectiveAction" -Type "Note"
Add-FieldIfMissing -List "WSP_Records" -Name "Remarks" -Type "Note"
Add-FieldIfMissing -List "WSP_Records" -Name "TestResultsJSON" -Type "Note"
Add-FieldIfMissing -List "WSP_Records" -Name "OverallResult" -Type "Text"

# ═════════════════════════════════════════════════════════════
# 4. WSP_Settings — add Value column
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Settings — adding missing columns..." -ForegroundColor Yellow

Add-FieldIfMissing -List "WSP_Settings" -Name "Value" -Type "Note"

# ══════════════════════════════════════════════════════════════
# 5. WSP_Limits — create if missing
# ═════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Limits..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Limits" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Limits already exists" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Limits" -Url "Lists/WSP_Limits" -Template GenericList
    Write-Host "  Created WSP_Limits" -ForegroundColor Green
}

Add-FieldIfMissing -List "WSP_Limits" -Name "ParamID" -Type "Text" -Required $true
Add-FieldIfMissing -List "WSP_Limits" -Name "WaterType" -Type "Choice" -Required $true `
    -Choices @("DRINKING","SPW","DENTAL","FOUNTAIN","POTABLE")
Add-FieldIfMissing -List "WSP_Limits" -Name "LimitValue" -Type "Text" -Required $true

# ══════════════════════════════════════════════════════════════
# 6. WSP_Presets — create if missing
# ═════════════════════════════════════════════════════════════
Write-Host "`n════ WSP_Presets..." -ForegroundColor Yellow

$list = Get-PnPList -Identity "WSP_Presets" -ErrorAction SilentlyContinue
if ($list) {
    Write-Host "  WSP_Presets already exists" -ForegroundColor DarkYellow
} else {
    New-PnPList -Title "WSP_Presets" -Url "Lists/WSP_Presets" -Template GenericList
    Write-Host "  Created WSP_Presets" -ForegroundColor Green
}

Add-FieldIfMissing -List "WSP_Presets" -Name "ParamIDs" -Type "Note"

# ══════════════════════════════════════════════════════════════
# SEED: 18 Parameters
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
    if ($existing) { continue }
    Add-PnPListItem -List "WSP_Parameters" -Values $p | Out-Null
    $paramCount++
    Write-Host "  + $($p.Title): $($p.DisplayName)" -ForegroundColor DarkGreen
}
Write-Host "  Seeded $paramCount new parameters" -ForegroundColor Green

# ══════════════════════════════════════════════════════════════
# SEED: Limits
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Seeding limits..." -ForegroundColor Yellow

$limits = @(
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
    @{ ParamID="pH";    WaterType="SPW"; LimitValue="7.2-7.8" }
    @{ ParamID="TURB";  WaterType="SPW"; LimitValue="5" }
    @{ ParamID="TEMP";  WaterType="SPW"; LimitValue="30" }
    @{ ParamID="HPC";   WaterType="SPW"; LimitValue="200" }
    @{ ParamID="ECOLI"; WaterType="SPW"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="SPW"; LimitValue="0" }
    @{ ParamID="LEG";   WaterType="SPW"; LimitValue="10" }
    @{ ParamID="VC";    WaterType="SPW"; LimitValue="0" }
    @{ ParamID="HPC";   WaterType="DENTAL"; LimitValue="200" }
    @{ ParamID="ECOLI"; WaterType="DENTAL"; LimitValue="0" }
    @{ ParamID="TC";    WaterType="DENTAL"; LimitValue="0" }
    @{ ParamID="LEG";   WaterType="DENTAL"; LimitValue="10" }
    @{ ParamID="PB";    WaterType="DENTAL"; LimitValue="10" }
    @{ ParamID="CU";    WaterType="DENTAL"; LimitValue="1" }
    @{ ParamID="F";     WaterType="DENTAL"; LimitValue="1.5" }
    @{ ParamID="N";     WaterType="DENTAL"; LimitValue="10" }
    @{ ParamID="pH";    WaterType="FOUNTAIN"; LimitValue="6.5-9.0" }
    @{ ParamID="TURB";  WaterType="FOUNTAIN"; LimitValue="0.5" }
    @{ ParamID="LEG";   WaterType="FOUNTAIN"; LimitValue="10" }
    @{ ParamID="HPC";   WaterType="FOUNTAIN"; LimitValue="1000" }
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
    if ($existing) { continue }
    $values = @{ Title = $title } + $l
    Add-PnPListItem -List "WSP_Limits" -Values $values | Out-Null
    $limitCount++
}
Write-Host "  Seeded $limitCount new limits" -ForegroundColor Green

# ══════════════════════════════════════════════════════════════
# SEED: Settings
# ══════════════════════════════════════════════════════════════
Write-Host "`n════ Seeding settings..." -ForegroundColor Yellow

$settings = @(
    @{ Title = "Theme";     Value = "light" }
    @{ Title = "AdminHash"; Value = "5c9ac9b321c335ce1ffe5e40dbfa38723ac83b3f33dbbaf221a525da037d5e01" }
)

foreach ($s in $settings) {
    $existing = Get-PnPListItem -List "WSP_Settings" -PageSize 5000 | Where-Object { $_["Title"] -eq $s.Title }
    if ($existing) {
        Write-Host "  - $($s.Title) already exists" -ForegroundColor DarkYellow
        continue
    }
    Add-PnPListItem -List "WSP_Settings" -Values $s | Out-Null
    Write-Host "  + $($s.Title)" -ForegroundColor DarkGreen
}

# ══════════════════════════════════════════════════════════════
Write-Host "`n═══════════════════════════════════════════════════" -ForegroundColor Cyan
Write-Host "  Fix complete!" -ForegroundColor Green
Write-Host "  All 6 lists should now have the correct columns." -ForegroundColor Cyan
Write-Host "═══════════════════════════════════════════════════`n" -ForegroundColor Cyan

Disconnect-PnPOnline
