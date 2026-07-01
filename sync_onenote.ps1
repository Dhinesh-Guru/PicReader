param (
    [string]$TextFilePath,
    [string]$Title = "PicReader Clip"
)

$ErrorActionPreference = "Stop"

try {
    # 1. Verify files
    if (!(Test-Path $TextFilePath)) {
        Write-Output "ERROR: Text file not found at $TextFilePath"
        exit 1
    }
    $content = Get-Content -Path $TextFilePath -Raw
    if ([string]::IsNullOrWhiteSpace($content)) {
        Write-Output "ERROR: Text content is empty."
        exit 1
    }

    # 2. Initialize OneNote COM
    Write-Output "Connecting to OneNote Desktop Application..."
    $oneNote = New-Object -ComObject OneNote.Application
    
    # 3. Get Top-Level Notebooks Hierarchy first to find the active notebook path
    [string]$xmlHierarchy = ""
    # hsSections = 1
    $oneNote.GetHierarchy("", 1, [ref]$xmlHierarchy)

    # 4. Parse Notebooks using Regex to find the target notebook path
    $notebookPath = ""
    $notebookId = ""
    $nbPattern = 'Notebook\s+([^>]+)'
    $nbMatches = [regex]::Matches($xmlHierarchy, $nbPattern)
    
    $notebooks = @()
    foreach ($m in $nbMatches) {
        $attrs = $m.Groups[1].Value
        $name = ""
        $path = ""
        $id = ""
        $isViewed = $false
        
        if ($attrs -match 'name="([^"]+)"') { $name = $Matches[1] }
        if ($attrs -match 'path="([^"]+)"') { $path = $Matches[1] }
        if ($attrs -match 'ID="([^"]+)"') { $id = $Matches[1] }
        if ($attrs -match 'isCurrentlyViewed="true"') { $isViewed = $true }
        
        if ($name -and $path) {
            $nbObj = [PSCustomObject]@{
                Name = $name
                Path = $path
                ID = $id
                IsViewed = $isViewed
            }
            $notebooks += $nbObj
            
            # Prefer D's Notebook
            if ($name -ieq "D's Notebook") {
                $notebookPath = $path
                $notebookId = $id
            }
        }
    }

    # Fallback to currently viewed notebook
    if (!$notebookPath) {
        $viewedNb = $notebooks | Where-Object { $_.IsViewed }
        if ($viewedNb) {
            $notebookPath = $viewedNb.Path
            $notebookId = $viewedNb.ID
        }
    }

    # Ultimate fallback to first notebook
    if (!$notebookPath -and $notebooks.Count -gt 0) {
        $notebookPath = $notebooks[0].Path
        $notebookId = $notebooks[0].ID
    }

    if (!$notebookPath) {
        Write-Output "ERROR: No active OneNote Notebook found. Please open OneNote first."
        exit 2
    }

    # 5. Open/Create the Section first using OpenHierarchy.
    # This loads the section into OneNote's active memory so it is cached and queryable.
    $sectionPath = $notebookPath
    if (!$sectionPath.EndsWith("/")) {
        $sectionPath += "/"
    }
    $sectionPath += "PicReader.one"

    Write-Output "Opening section directly at path: $sectionPath"
    $sectionId = ""
    $oneNote.OpenHierarchy($sectionPath, "", [ref]$sectionId, 3) # cftSection = 3

    if (!$sectionId) {
        Write-Output "ERROR: Failed to open or create 'PicReader' section."
        exit 2
    }

    Write-Output "Successfully connected to 'PicReader' section (ID: $sectionId)"

    # 6. Locate the target page named "PicReaderText" using the COM FindPages search engine.
    # This bypasses all lazy-load GetHierarchy limitations and is extremely fast.
    Write-Output "Searching for page 'PicReaderText'..."
    [string]$searchXml = ""
    # FindPages(bstrStartNodeID, bstrSearchString, pbstrXmlOut, fIncludeUnindexedPages)
    $oneNote.FindPages($notebookId, "PicReaderText", [ref]$searchXml, $true)

    $pageId = ""
    $pagePattern = 'Page\s+([^>]+)'
    $pageMatches = [regex]::Matches($searchXml, $pagePattern)
    foreach ($pm in $pageMatches) {
        $attrs = $pm.Groups[1].Value
        $pName = ""
        $pgId = ""
        if ($attrs -match 'name="([^"]+)"') { $pName = $Matches[1] }
        if ($attrs -match 'ID="([^"]+)"') { $pgId = $Matches[1] }
        if ($pName -ieq "PicReaderText") {
            $pageId = $pgId
            break
        }
    }

    $isBrandNewPage = $false
    if (!$pageId) {
        Write-Output "Page 'PicReaderText' not found. Creating it..."
        $oneNote.CreateNewPage($sectionId, [ref]$pageId)
        $isBrandNewPage = $true
    } else {
        Write-Output "Found existing page 'PicReaderText' (ID: $pageId). Appending content..."
    }

    # 7. Get the current page XML content
    [string]$pageXml = ""
    $oneNote.GetPageContent($pageId, [ref]$pageXml)
    [xml]$pageDoc = $pageXml
    $nsUri = $pageDoc.DocumentElement.NamespaceURI

    # 8. Set Page Title if it's a brand new page
    if ($isBrandNewPage) {
        $titleNode = $pageDoc.GetElementsByTagName("Title") | Select-Object -First 1
        if ($null -eq $titleNode) {
            $titleNode = $pageDoc.CreateElement("Title", $nsUri)
            $pageDoc.DocumentElement.AppendChild($titleNode) | Out-Null
        }
        $oeNode = $titleNode.GetElementsByTagName("OE") | Select-Object -First 1
        if ($null -eq $oeNode) {
            $oeNode = $pageDoc.CreateElement("OE", $nsUri)
            $titleNode.AppendChild($oeNode) | Out-Null
        }
        $tNode = $oeNode.GetElementsByTagName("T") | Select-Object -First 1
        if ($null -eq $tNode) {
            $tNode = $pageDoc.CreateElement("T", $nsUri)
            $oeNode.AppendChild($tNode) | Out-Null
        }
        $tNode.InnerText = "PicReaderText"
    }

    # 9. Find or create the main Outline container
    $outline = $pageDoc.GetElementsByTagName("Outline") | Select-Object -First 1
    if ($null -eq $outline) {
        $outline = $pageDoc.CreateElement("Outline", $nsUri)
        $pageDoc.DocumentElement.AppendChild($outline) | Out-Null
    }

    $oeChildren = $outline.GetElementsByTagName("OEChildren") | Select-Object -First 1
    if ($null -eq $oeChildren) {
        $oeChildren = $pageDoc.CreateElement("OEChildren", $nsUri)
        $outline.AppendChild($oeChildren) | Out-Null
    }

    # 10. Add spacing / separator if appending to existing content
    if (!$isBrandNewPage -and $oeChildren.ChildNodes.Count -gt 0) {
        # Blank line
        $emptyOe = $pageDoc.CreateElement("OE", $nsUri)
        $emptyT = $pageDoc.CreateElement("T", $nsUri)
        $emptyT.InnerText = ""
        $emptyOe.AppendChild($emptyT) | Out-Null
        $oeChildren.AppendChild($emptyOe) | Out-Null

        # Divider with Timestamp
        $timestamp = Get-Date -Format "dd MMMM yyyy HH:mm"
        $dividerOe = $pageDoc.CreateElement("OE", $nsUri)
        $dividerT = $pageDoc.CreateElement("T", $nsUri)
        $dividerCData = $pageDoc.CreateCDataSection("--- Clip Synced: $timestamp ---")
        $dividerT.AppendChild($dividerCData) | Out-Null
        $dividerOe.AppendChild($dividerT) | Out-Null
        $oeChildren.AppendChild($dividerOe) | Out-Null
    }

    # 11. Append the new OCR lines of text
    $lines = $content -split "`r?`n"
    foreach ($line in $lines) {
        if ($line.Trim().Length -gt 0) {
            $oe = $pageDoc.CreateElement("OE", $nsUri)
            $tNode = $pageDoc.CreateElement("T", $nsUri)
            $cdata = $pageDoc.CreateCDataSection($line.Trim())
            $tNode.AppendChild($cdata) | Out-Null
            $oe.AppendChild($tNode) | Out-Null
            $oeChildren.AppendChild($oe) | Out-Null
        }
    }

    # 12. Write and save page content updates back to OneNote
    Write-Output "Uploading content to page 'PicReaderText'..."
    $oneNote.UpdatePageContent($pageDoc.OuterXml)
    
    Write-Output "SUCCESS: Successfully appended note to OneNote page 'PicReaderText'!"
} catch {
    Write-Output "ERROR: $_"
    exit 3
}
