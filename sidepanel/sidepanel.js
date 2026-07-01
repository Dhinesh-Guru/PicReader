let tesseractWorker = null;
let isOcrInitializing = false;
let isOneNoteOnline = false;

// DOM Elements
const btnVideo = document.getElementById('btn-video');
const btnCrop = document.getElementById('btn-crop');
const statusText = document.getElementById('status-text');
const onenoteBadge = document.getElementById('onenote-badge');
const previewPanel = document.getElementById('preview-panel');
const previewImg = document.getElementById('capture-img-preview');
const btnClearPreview = document.getElementById('btn-clear-preview');
const progressPanel = document.getElementById('progress-panel');
const progressMessage = document.getElementById('progress-message');
const progressPercentage = document.getElementById('progress-percentage');
const progressFill = document.getElementById('progress-fill');
const ocrOutput = document.getElementById('ocr-output');
const btnCopyOcr = document.getElementById('btn-copy-ocr');
const btnAppendNotes = document.getElementById('btn-append-notes');
const btnSendOneNote = document.getElementById('btn-send-onenote');
const notesNotebook = document.getElementById('notes-notebook');
const btnCopyNotes = document.getElementById('btn-copy-notes');
const btnSyncOneNote = document.getElementById('btn-sync-onenote');
const btnDownloadNotes = document.getElementById('btn-download-notes');
const btnClearNotes = document.getElementById('btn-clear-notes');

// Helper to update status badge UI
function updateStatus(text, type = 'ready') {
  statusText.textContent = `Status: ${text}`;
  statusText.className = 'status-badge';
  if (type === 'processing') {
    statusText.classList.add('processing');
  } else if (type === 'copied') {
    statusText.classList.add('copied');
  }
}

// Helper to show/hide progress
function showProgress(show) {
  progressPanel.style.display = show ? 'flex' : 'none';
}

// Helper to set progress values
function setProgress(msg, percent) {
  progressMessage.textContent = msg;
  progressPercentage.textContent = `${percent}%`;
  progressFill.style.width = `${percent}%`;
}

// Helper to capitalize strings
function capitalize(str) {
  if (!str) return '';
  return str.charAt(0).toUpperCase() + str.slice(1);
}

// Detect WebAssembly SIMD support
async function isSimdSupported() {
  try {
    // A tiny WebAssembly binary that checks SIMD (v128) support
    return await WebAssembly.validate(new Uint8Array([
      0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 9, 1, 7, 0, 65, 0, 253, 15, 11
    ]));
  } catch (e) {
    return false;
  }
}

// Initialize Tesseract Worker (Lazy and Cached)
async function getTesseractWorker() {
  if (tesseractWorker) return tesseractWorker;
  if (isOcrInitializing) {
    // Wait if already initializing
    while (isOcrInitializing) {
      await new Promise(resolve => setTimeout(resolve, 100));
    }
    if (tesseractWorker) return tesseractWorker;
  }

  isOcrInitializing = true;
  updateStatus("Initializing...", "processing");
  showProgress(true);
  setProgress("Checking system capabilities...", 10);

  const useSimd = await isSimdSupported();
  const coreFile = useSimd ? 'tesseract-core-simd.wasm.js' : 'tesseract-core.wasm.js';
  console.log(`Initializing Tesseract with core: ${coreFile} (SIMD: ${useSimd})`);

  try {
    setProgress("Loading Tesseract engine...", 35);
    // In Tesseract.js v5/v6, language and OEM are passed as the first two parameters.
    // This automatically triggers internal load and initialization of the language.
    tesseractWorker = await Tesseract.createWorker('eng', 1, {
      workerPath: chrome.runtime.getURL('lib/worker.min.js'),
      corePath: chrome.runtime.getURL(`lib/${coreFile}`),
      langPath: chrome.runtime.getURL('lib/lang/'),
      workerBlobURL: false,
      logger: (m) => {
        if (m.status === 'recognizing text') {
          const percent = Math.round(m.progress * 100);
          setProgress("Reading text...", percent);
        } else {
          // Log other stages (e.g. loading language traineddata)
          setProgress(capitalize(m.status), 40);
        }
      }
    });
    
    setProgress("Done", 100);
    setTimeout(() => showProgress(false), 500);
    updateStatus("Ready");
  } catch (err) {
    console.error("Tesseract initialization failed:", err);
    updateStatus("Engine Error", "processing");
    setProgress("Initialization failed: " + (err ? err.message : 'Unknown error'), 0);
    tesseractWorker = null;
  } finally {
    isOcrInitializing = false;
  }

  return tesseractWorker;
}

// OneNote Sync Server Helpers
async function checkOneNoteStatus() {
  try {
    const res = await fetch('http://127.0.0.1:4012/status');
    const data = await res.json();
    if (data.status === 'ok') {
      isOneNoteOnline = true;
      onenoteBadge.textContent = 'OneNote: Connected';
      onenoteBadge.style.background = 'rgba(34, 197, 94, 0.1)';
      onenoteBadge.style.borderColor = 'rgba(34, 197, 94, 0.2)';
      onenoteBadge.style.color = '#4ade80';
      btnSyncOneNote.disabled = !notesNotebook.value.trim();
      if (ocrOutput.value.trim()) {
        btnSendOneNote.disabled = false;
      }
    } else {
      throw new Error();
    }
  } catch (e) {
    isOneNoteOnline = false;
    onenoteBadge.textContent = 'OneNote: Offline';
    onenoteBadge.style.background = 'rgba(120, 113, 108, 0.1)';
    onenoteBadge.style.borderColor = 'rgba(120, 113, 108, 0.2)';
    onenoteBadge.style.color = '#a8a29e';
    btnSendOneNote.disabled = true;
    btnSyncOneNote.disabled = true;
  }
}

async function syncToOneNote(text, customTitle = null) {
  if (!isOneNoteOnline) {
    alert("OneNote Sync Server is offline. Please start it by running 'npm start' in the extension folder.");
    return false;
  }

  updateStatus("Syncing to OneNote...", "processing");
  
  let pageTitle = customTitle || "PicReader Clip";
  if (!customTitle) {
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (tab && tab.title) {
        pageTitle = tab.title.replace(/[\\/:*?\"<>|]/g, "").substring(0, 80);
      }
    } catch (e) {
      console.error("Failed to query tab title:", e);
    }
  }

  try {
    const response = await fetch('http://127.0.0.1:4012/sync', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: text, title: pageTitle })
    });

    const result = await response.json();
    if (result.success) {
      updateStatus("Synced!", "copied");
      setTimeout(() => updateStatus("Ready"), 2500);
      return true;
    } else {
      alert("OneNote Sync Error: " + (result.error || "Failed to save note."));
      updateStatus("Failed", "processing");
      setTimeout(() => updateStatus("Ready"), 2500);
      return false;
    }
  } catch (err) {
    console.error("Network error during OneNote sync:", err);
    alert("Connection to OneNote local sync server failed.");
    updateStatus("Failed", "processing");
    setTimeout(() => updateStatus("Ready"), 2500);
    return false;
  }
}

// Process Image with OCR
async function performOCR(imageDataUrl) {
  const worker = await getTesseractWorker();
  if (!worker) {
    alert("Could not initialize OCR engine. Make sure the extension files are fully loaded.");
    return;
  }

  updateStatus("Extracting text...", "processing");
  showProgress(true);
  setProgress("Extracting text from image...", 0);

  try {
    const result = await worker.recognize(imageDataUrl);
    const text = result.data.text.trim();

    ocrOutput.value = text;
    btnCopyOcr.disabled = !text;
    btnAppendNotes.disabled = !text;
    btnSendOneNote.disabled = !text || !isOneNoteOnline;
    updateStatus("Ready");

    // Smooth scroll to output area
    ocrOutput.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (err) {
    console.error("OCR recognition error:", err);
    alert("OCR failed: " + err.message);
    updateStatus("Failed", "processing");
  } finally {
    showProgress(false);
  }
}

// Crop screenshot based on coordinates
function cropScreenshot(tabScreenshotUrl, bounds) {
  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    const dpr = bounds.devicePixelRatio || 1;
    
    // Scale crop coordinates by device pixel ratio to match physical screenshot dimensions
    const cropX = bounds.x * dpr;
    const cropY = bounds.y * dpr;
    const cropW = bounds.width * dpr;
    const cropH = bounds.height * dpr;

    canvas.width = bounds.width;
    canvas.height = bounds.height;
    
    const ctx = canvas.getContext('2d');
    
    // Draw cropped portion
    ctx.drawImage(
      img,
      cropX, cropY, cropW, cropH,
      0, 0, bounds.width, bounds.height
    );

    const croppedDataUrl = canvas.toDataURL('image/png');
    
    // Display preview
    previewImg.src = croppedDataUrl;
    previewPanel.style.display = 'block';

    // Perform OCR
    performOCR(croppedDataUrl);
  };
  
  img.onerror = (err) => {
    console.error("Failed to load full screen capture:", err);
    alert("Could not process captured screen image.");
  };

  img.src = tabScreenshotUrl;
}

// Save notes to chrome local storage
function saveNotes() {
  try {
    if (chrome && chrome.storage && chrome.storage.local) {
      const text = notesNotebook.value;
      chrome.storage.local.set({ notes: text }, () => {
        console.log("Notes auto-saved.");
      });
    } else {
      console.warn("chrome.storage.local is not available.");
    }
  } catch (e) {
    console.error("Failed to save notes:", e);
  }
}

// Load notes from storage
function loadNotes() {
  try {
    if (chrome && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['notes'], (result) => {
        if (result.notes !== undefined) {
          notesNotebook.value = result.notes;
        }
      });
    } else {
      console.warn("chrome.storage.local is not available.");
    }
  } catch (e) {
    console.error("Failed to load notes:", e);
  }
}

// UI Event Listeners
document.addEventListener('DOMContentLoaded', () => {
  loadNotes();
  
  // Check OneNote Local Sync status immediately and poll every 5s
  checkOneNoteStatus();
  setInterval(checkOneNoteStatus, 5000);

  // Button: Capture Video
  btnVideo.addEventListener('click', async () => {
    updateStatus("Locating video...", "processing");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        alert("No active tab found. Please click on a webpage tab first.");
        updateStatus("Ready");
        return;
      }

      if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:'))) {
        alert("PicReader cannot capture text on browser system pages. Please open a webpage (like a YouTube video) and try again!");
        updateStatus("Ready");
        return;
      }

      chrome.tabs.sendMessage(tab.id, { action: "trigger_video_capture" }, (response) => {
        if (chrome.runtime.lastError || !response) {
          console.log("Communication failed:", chrome.runtime.lastError);
          alert("Could not connect to the webpage. Please refresh the page and try again!");
          updateStatus("Ready");
        }
      });
    } catch (err) {
      console.error("Failed to capture video:", err);
      alert("An error occurred: " + err.message);
      updateStatus("Ready");
    }
  });

  // Button: Crop Screen
  btnCrop.addEventListener('click', async () => {
    updateStatus("Activating crop...", "processing");
    try {
      const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
      if (!tab) {
        alert("No active tab found. Please click on a webpage tab first.");
        updateStatus("Ready");
        return;
      }

      if (tab.url && (tab.url.startsWith('chrome://') || tab.url.startsWith('chrome-extension://') || tab.url.startsWith('edge://') || tab.url.startsWith('about:'))) {
        alert("PicReader cannot crop on browser system pages. Please open a webpage (like a YouTube video) and try again!");
        updateStatus("Ready");
        return;
      }

      chrome.tabs.sendMessage(tab.id, { action: "trigger_crop" }, (response) => {
        if (chrome.runtime.lastError || !response) {
          console.log("Communication failed:", chrome.runtime.lastError);
          alert("Could not connect to the webpage. Please refresh the page and try again!");
          updateStatus("Ready");
        }
      });
    } catch (err) {
      console.error("Failed to start crop:", err);
      alert("An error occurred: " + err.message);
      updateStatus("Ready");
    }
  });

  // Clear Preview Button
  btnClearPreview.addEventListener('click', (e) => {
    e.preventDefault();
    e.stopPropagation();
    
    // Hide panels
    previewPanel.style.display = 'none';
    progressPanel.style.display = 'none';
    
    // Reset images and text fields
    previewImg.src = '';
    ocrOutput.value = '';
    
    // Disable action buttons
    btnCopyOcr.disabled = true;
    btnAppendNotes.disabled = true;
    btnSendOneNote.disabled = true;
    
    // Reset status
    updateStatus("Ready");
  });

  // Copy Extracted Text Button
  btnCopyOcr.addEventListener('click', () => {
    const text = ocrOutput.value;
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      updateStatus("Copied Text!", "copied");
      setTimeout(() => updateStatus("Ready"), 2000);
    }).catch(err => {
      console.error("Clipboard copy failed:", err);
    });
  });

  // Append Extracted Text to Notes Button
  btnAppendNotes.addEventListener('click', () => {
    const text = ocrOutput.value;
    if (!text) return;

    const currentNotes = notesNotebook.value;
    const separator = currentNotes ? "\n\n---\n" : "";
    const timestamp = `[Captured: ${new Date().toLocaleTimeString([], {hour: '2-digit', minute:'2-digit'})}]\n`;
    
    notesNotebook.value = currentNotes + separator + timestamp + text;
    saveNotes();
    
    // Enable sync button since notepad now has content
    if (isOneNoteOnline) {
      btnSyncOneNote.disabled = false;
    }

    // Visual feedback
    const originalText = btnAppendNotes.innerText;
    btnAppendNotes.innerText = "Added!";
    btnAppendNotes.style.borderColor = "var(--cyan-light)";
    
    setTimeout(() => {
      btnAppendNotes.innerText = originalText;
      btnAppendNotes.style.borderColor = "";
    }, 1500);

    notesNotebook.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });

  // Send Extracted Text to OneNote Button
  btnSendOneNote.addEventListener('click', async () => {
    const text = ocrOutput.value;
    if (!text) return;

    const originalText = btnSendOneNote.innerText;
    btnSendOneNote.innerText = "Syncing...";
    btnSendOneNote.disabled = true;

    const success = await syncToOneNote(text);
    btnSendOneNote.disabled = false;

    if (success) {
      btnSendOneNote.innerText = "Synced!";
      btnSendOneNote.style.borderColor = "#4ade80";
      setTimeout(() => {
        btnSendOneNote.innerText = originalText;
        btnSendOneNote.style.borderColor = "rgba(192, 132, 252, 0.2)";
      }, 2000);
    } else {
      btnSendOneNote.innerText = originalText;
    }
  });

  // Notebook content auto-save
  notesNotebook.addEventListener('input', () => {
    saveNotes();
    if (isOneNoteOnline) {
      btnSyncOneNote.disabled = !notesNotebook.value.trim();
    }
  });

  // Copy All Notes Button
  btnCopyNotes.addEventListener('click', () => {
    const text = notesNotebook.value;
    if (!text) return;

    navigator.clipboard.writeText(text).then(() => {
      updateStatus("Copied Notes!", "copied");
      setTimeout(() => updateStatus("Ready"), 2000);
    }).catch(err => {
      console.error("Clipboard copy failed:", err);
    });
  });

  // Sync entire Notepad to OneNote
  btnSyncOneNote.addEventListener('click', async () => {
    const text = notesNotebook.value;
    if (!text) return;

    const originalText = btnSyncOneNote.innerText;
    btnSyncOneNote.innerText = "Syncing...";
    btnSyncOneNote.disabled = true;

    const success = await syncToOneNote(text, "My PicReader Notepad Workspace");
    btnSyncOneNote.disabled = false;

    if (success) {
      btnSyncOneNote.innerText = "Synced!";
      btnSyncOneNote.style.borderColor = "#4ade80";
      setTimeout(() => {
        btnSyncOneNote.innerText = originalText;
        btnSyncOneNote.style.borderColor = "rgba(192, 132, 252, 0.2)";
      }, 2000);
    } else {
      btnSyncOneNote.innerText = originalText;
    }
  });

  // Download Notes as text file
  btnDownloadNotes.addEventListener('click', () => {
    const text = notesNotebook.value;
    if (!text) return;

    const blob = new Blob([text], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    
    // Create filename with date
    const dateStr = new Date().toISOString().slice(0,10);
    a.download = `picreader-notes-${dateStr}.txt`;
    a.href = url;
    a.click();
    
    URL.revokeObjectURL(url);
  });

  // Clear Notebook Button
  btnClearNotes.addEventListener('click', () => {
    if (confirm("Are you sure you want to clear your notepad? This cannot be undone.")) {
      notesNotebook.value = '';
      saveNotes();
      btnSyncOneNote.disabled = true;
    }
  });
});

// Listener for messages from background/content script
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "process_captured_image") {
    // Set preview
    previewImg.src = request.dataUrl;
    previewPanel.style.display = 'block';
    
    // Run OCR
    performOCR(request.dataUrl);
    sendResponse({ success: true });
  } 
  
  else if (request.action === "process_crop_bounds") {
    const bounds = request.bounds;
    
    // Capture the visible tab from background worker
    chrome.runtime.sendMessage({ action: "capture_tab" }, (response) => {
      if (response && response.dataUrl) {
        cropScreenshot(response.dataUrl, bounds);
      } else {
        alert("Failed to capture screen image. Make sure the tab is fully loaded and active.");
        updateStatus("Ready");
      }
    });
    sendResponse({ success: true });
  }
});
