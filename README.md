# PicReader 🔍📝

PicReader is a powerful, lightweight browser extension for Chrome, Brave, and Edge that lets you capture text from paused YouTube videos, cropped screen areas, or local images, and sync them directly into a single page in your desktop **Microsoft OneNote** application. 

It is designed for students, researchers, and developers who want to take quick notes from video lectures or web documents without having to pause, type, or switch windows manually.

---

## 🌟 Key Features

*   **Draggable Floating Lens Widget**: A sleek, non-intrusive floating button appears in the bottom-right corner of webpages. Drag it anywhere you like on your screen.
*   **YouTube Video Text Grabbing**: Capture text directly from paused YouTube videos with one click (zero frame distortion or canvas-tainting).
*   **Area Screen Cropping**: Crop any portion of a webpage to extract text using a fluid, interactive screen selector.
*   **100% Offline OCR (Tesseract.js)**: All image-to-text processing runs fully locally within the extension page using bundled WebAssembly (WASM) cores, standard worker threads, and English language models. Fully compliant with browser Manifest V3 Content Security Policies.
*   **Microsoft OneNote COM Desktop Automation**: Connects directly to your local desktop OneNote application using an automated Windows PowerShell script (`sync_onenote.ps1`) and a local Node.js server.
*   **Single-Page Append System**: All synced notes are appended chronologically to a single page named **`PicReaderText`** inside the **`PicReader`** section, separated by clean, timestamped dividers (e.g. `--- Clip Synced: 01 July 2026 21:10 ---`).
*   **Sidepanel Workspace**: Keep track of your clips in a dedicated browser sidepanel, featuring a temporary notepad where you can edit, export as text, copy, or sync notes.

---

## 📋 Prerequisites

*   **Operating System**: Windows (required for OneNote COM desktop automation).
*   **Node.js**: Installed (v14 or higher).
*   **Microsoft OneNote**: Desktop client installed (Office 365, OneNote 2016, etc.) with a section named **`PicReader`** created in your active notebook.

---

## 🚀 Setup & Installation

### 1. Start the OneNote Local Sync Server
1. Open a terminal/command prompt inside the `PicReader` project folder.
2. Install the lightweight Node.js dependencies:
   ```bash
   npm install
   ```
3. Start the sync server:
   ```bash
   npm start
   ```
   *You should see the message: `PicReader OneNote Local Sync Server running on http://127.0.0.1:4012`*

### 2. Load the Extension in Your Browser (Brave, Chrome, or Edge)
1. Open your browser and navigate to the Extensions management page:
   *   **Brave**: `brave://extensions`
   *   **Chrome**: `chrome://extensions`
   *   **Edge**: `edge://extensions`
2. Enable **Developer mode** (usually a toggle in the top-right corner).
3. Click **Load unpacked** (top-left corner).
4. Select the `PicReader` project folder.

---

## 📖 How to Use

1. **Activate the Lens**: Open a webpage (e.g., [YouTube](https://www.youtube.com)). A cyan lens icon will appear in the bottom-right corner.
2. **Open the Sidepanel**: Click the lens icon or open the extension from your toolbar. The sidepanel will slide out.
3. **Verify Connection**: Ensure the top-left badge displays **`OneNote: Connected`** (green) and the top-right status displays **`Status: Ready`** (cyan).
4. **Grab Text**:
    *   **From Videos**: Pause a YouTube video and click **Capture Video Text**.
    *   **From Screen Areas**: Click **Crop Screen Area** and drag a rectangle over any text.
5. **Review OCR**: The captured clip will show in the preview area and the extracted text will appear in the text box.
6. **Save / Sync**:
    *   Click **Send to OneNote** to send that specific clip directly to your OneNote `PicReaderText` page.
    *   Click **Add to Notes** to append it to your sidepanel notepad.
    *   Click **Sync to OneNote** at the bottom of the notepad to push your entire compiled notepad to OneNote in one go.

---

## 📁 Project Structure

```text
PicReader/
│
├── manifest.json              # Extension configuration & MV3 permissions
├── server.js                  # Node.js local sync server (port 4012)
├── sync_onenote.ps1           # Windows PowerShell script for OneNote COM automation
├── .gitignore                 # Files excluded from git version control
├── README.md                  # Project documentation
│
├── background/
│   └── background.js          # Background service worker (injection lifecycle)
│
├── content/
│   ├── content.js             # Content script (draggable FAB & area crop selector)
│   └── content.css            # Styles for FAB & glassmorphism crop overlays
│
├── sidepanel/
│   ├── sidepanel.html         # Sidepanel workspace layout
│   ├── sidepanel.js           # Client-side Tesseract OCR & HTTP sync handlers
│   └── sidepanel.css          # Styling for sidepanel UI
│
├── lib/                       # Bundled offline OCR dependencies
│   ├── tesseract.min.js
│   ├── worker.min.js
│   ├── tesseract-core.wasm.js
│   ├── tesseract-core-simd.wasm.js
│   ├── tesseract-core.wasm
│   ├── tesseract-core-simd.wasm
│   └── lang/
│       └── eng.traineddata.gz # Local English trained language data
│
└── icons/                     # Extension branding icons
    ├── icon16.png
    ├── icon48.png
    └── icon128.png
```

---

## 🛠️ Tech Stack & Architecture

*   **Frontend**: HTML5, Vanilla CSS3 (with responsive variables and transitions), JavaScript (ES6+).
*   **OCR Processor**: `Tesseract.js` running locally via WebAssembly with multi-threading (web worker) and SIMD support detection.
*   **Local Server**: Node.js `http` module handling local POST endpoints on loopback `127.0.0.1`.
*   **Desktop Integrator**: Windows PowerShell executing Microsoft OneNote COM automation APIs.
