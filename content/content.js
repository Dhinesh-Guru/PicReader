(function() {
  // Prevent double injection
  if (document.getElementById('lensocr-fab-container')) return;

  let isDragging = false;
  let dragStartX, dragStartY;
  let fabInitialRight, fabInitialBottom;
  let mouseHasMoved = false;

  // Initialize the FAB
  function initFAB() {
    const container = document.createElement('div');
    container.id = 'lensocr-fab-container';
    
    // SVG icons
    const lensIcon = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2m10 0h2a2 2 0 0 1 2 2v2m0 10v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2"></path><circle cx="12" cy="12" r="3"></circle></svg>`;
    const closeIcon = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>`;
    const videoIcon = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="23 7 16 12 23 17 23 7"></polygon><rect x="1" y="5" width="15" height="14" rx="2" ry="2"></rect><circle cx="8" cy="12" r="2"></circle></svg>`;
    const cropIcon = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 1v3H1v14c0 1.1.9 2 2 2h14v5h3v-5h3v-3H20V6H6V1zM20 20H4V8h12c1.1 0 2 .9 2 2v10z"></path></svg>`;
    const notesIcon = `<svg viewBox="0 0 24 24" fill="none" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path><polyline points="14 2 14 8 20 8"></polyline><line x1="16" y1="13" x2="8" y2="13"></line><line x1="16" y1="17" x2="8" y2="17"></line><polyline points="10 9 9 9 8 9"></polyline></svg>`;

    container.innerHTML = `
      <button class="lensocr-fab" title="LensOCR Options">
        <span class="lensocr-icon-main">${lensIcon}</span>
      </button>
      <div class="lensocr-menu">
        <button class="lensocr-menu-item" id="lensocr-menu-video">
          ${videoIcon}
          <span>Grab Video Text</span>
        </button>
        <button class="lensocr-menu-item" id="lensocr-menu-crop">
          ${cropIcon}
          <span>Crop Screen Area</span>
        </button>
        <button class="lensocr-menu-item" id="lensocr-menu-notes">
          ${notesIcon}
          <span>Open Notebook</span>
        </button>
      </div>
    `;

    document.body.appendChild(container);

    const fabButton = container.querySelector('.lensocr-fab');
    const menu = container.querySelector('.lensocr-menu');
    const videoBtn = container.querySelector('#lensocr-menu-video');
    const cropBtn = container.querySelector('#lensocr-menu-crop');
    const notesBtn = container.querySelector('#lensocr-menu-notes');

    // Make floating button draggable
    fabButton.addEventListener('mousedown', (e) => {
      // Only left click
      if (e.button !== 0) return;
      isDragging = true;
      mouseHasMoved = false;
      dragStartX = e.clientX;
      dragStartY = e.clientY;
      
      const style = window.getComputedStyle(container);
      fabInitialRight = parseInt(style.right, 10);
      fabInitialBottom = parseInt(style.bottom, 10);
      
      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', stopDrag);
      e.preventDefault();
    });

    function onDrag(e) {
      if (!isDragging) return;
      const deltaX = dragStartX - e.clientX;
      const deltaY = dragStartY - e.clientY;
      
      if (Math.abs(deltaX) > 5 || Math.abs(deltaY) > 5) {
        mouseHasMoved = true;
      }
      
      container.style.right = `${fabInitialRight + deltaX}px`;
      container.style.bottom = `${fabInitialBottom + deltaY}px`;
    }

    function stopDrag(e) {
      isDragging = false;
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', stopDrag);
    }

    // Toggle menu on click (if not dragged)
    fabButton.addEventListener('click', (e) => {
      if (mouseHasMoved) return; // Dragged, don't click
      
      const isOpen = menu.classList.contains('show');
      if (isOpen) {
        closeMenu();
      } else {
        openMenu();
      }
    });

    function openMenu() {
      // Check if a video is on the page to enable/disable button
      const hasVideo = !!document.querySelector('video');
      if (hasVideo) {
        videoBtn.classList.remove('disabled');
        videoBtn.title = "Capture paused video frame and extract text";
      } else {
        videoBtn.classList.add('disabled');
        videoBtn.title = "No video player detected on this page";
      }
      
      menu.classList.add('show');
      fabButton.classList.add('active');
      fabButton.innerHTML = closeIcon;
    }

    function closeMenu() {
      menu.classList.remove('show');
      fabButton.classList.remove('active');
      fabButton.innerHTML = lensIcon;
    }

    // Menu Action: Grab Video Text
    videoBtn.addEventListener('click', () => {
      closeMenu();
      captureVideoFrame();
    });

    // Menu Action: Crop Screen Area
    cropBtn.addEventListener('click', () => {
      closeMenu();
      startCropSelection();
    });

    // Menu Action: Open Side Panel Notes
    notesBtn.addEventListener('click', () => {
      closeMenu();
      chrome.runtime.sendMessage({ action: "open_sidepanel" }, (response) => {
        if (chrome.runtime.lastError || !response || !response.success) {
          // Fallback alert if programmatic open is blocked (e.g. older versions)
          alert("Click the extension icon in your browser toolbar to open the Notebook!");
        }
      });
    });

    // Close menu when clicking outside
    document.addEventListener('mousedown', (e) => {
      if (!container.contains(e.target) && menu.classList.contains('show')) {
        closeMenu();
      }
    });
  }

  // Find and Capture the active Video Frame
  function captureVideoFrame() {
    const video = document.querySelector('video');
    if (!video) {
      alert("No video element found on this page.");
      return;
    }

    try {
      // Draw video frame to canvas
      const canvas = document.createElement('canvas');
      canvas.width = video.videoWidth || video.clientWidth;
      canvas.height = video.videoHeight || video.clientHeight;
      const ctx = canvas.getContext('2d');
      
      // Draw the video contents
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');

      // Send image to the side panel
      chrome.runtime.sendMessage({ 
        action: "open_sidepanel" 
      }, () => {
        // Delay slightly to give sidepanel time to open/initialize listeners
        setTimeout(() => {
          chrome.runtime.sendMessage({
            action: "process_captured_image",
            source: "video",
            dataUrl: dataUrl
          });
        }, 300);
      });
    } catch (e) {
      console.error("Failed to direct-capture video frame. Falling back to tab capture:", e);
      // Fallback: If drawing to canvas is blocked due to CORS or other reasons,
      // we can do a crop of the video area using a screenshot.
      const rect = video.getBoundingClientRect();
      chrome.runtime.sendMessage({ action: "open_sidepanel" }, () => {
        setTimeout(() => {
          // Request a screenshot and crop it based on video bounds
          chrome.runtime.sendMessage({
            action: "process_crop_bounds",
            bounds: {
              x: rect.left,
              y: rect.top,
              width: rect.width,
              height: rect.height,
              devicePixelRatio: window.devicePixelRatio || 1
            },
            source: "video-fallback"
          });
        }, 300);
      });
    }
  }

  // Interactive Screen Crop Selection
  function startCropSelection() {
    // Hide the FAB container during crop selection
    const fabContainer = document.getElementById('lensocr-fab-container');
    if (fabContainer) fabContainer.style.display = 'none';

    // Create Overlay
    const overlay = document.createElement('div');
    overlay.id = 'lensocr-crop-overlay';
    overlay.innerHTML = `
      <div class="lensocr-overlay-hint">
        Drag to select area | Press <span>ESC</span> to Cancel
      </div>
    `;
    document.body.appendChild(overlay);
    overlay.style.display = 'block';

    let startX, startY;
    let cropBox = null;
    let isDrawingCrop = false;

    // ESC to cancel selection
    function handleKeyDown(e) {
      if (e.key === 'Escape') {
        cleanup();
      }
    }
    window.addEventListener('keydown', handleKeyDown);

    function cleanup() {
      window.removeEventListener('keydown', handleKeyDown);
      if (overlay && overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
      if (fabContainer) fabContainer.style.display = 'block';
    }

    overlay.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return; // Only left click
      isDrawingCrop = true;
      startX = e.clientX;
      startY = e.clientY;

      cropBox = document.createElement('div');
      cropBox.className = 'lensocr-crop-box';
      cropBox.style.left = `${startX}px`;
      cropBox.style.top = `${startY}px`;
      
      const info = document.createElement('div');
      info.className = 'lensocr-crop-info';
      info.textContent = '0 x 0';
      cropBox.appendChild(info);

      overlay.appendChild(cropBox);
    });

    overlay.addEventListener('mousemove', (e) => {
      if (!isDrawingCrop) return;
      
      const currentX = e.clientX;
      const currentY = e.clientY;
      
      const x = Math.min(startX, currentX);
      const y = Math.min(startY, currentY);
      const width = Math.abs(startX - currentX);
      const height = Math.abs(startY - currentY);
      
      cropBox.style.left = `${x}px`;
      cropBox.style.top = `${y}px`;
      cropBox.style.width = `${width}px`;
      cropBox.style.height = `${height}px`;

      const info = cropBox.querySelector('.lensocr-crop-info');
      if (info) {
        info.textContent = `${Math.round(width)} x ${Math.round(height)}px`;
      }
    });

    overlay.addEventListener('mouseup', (e) => {
      if (!isDrawingCrop) return;
      isDrawingCrop = false;

      const endX = e.clientX;
      const endY = e.clientY;
      
      const x = Math.min(startX, endX);
      const y = Math.min(startY, endY);
      const width = Math.abs(startX - endX);
      const height = Math.abs(startY - endY);

      cleanup();

      // Avoid capturing tiny accidental clicks
      if (width < 10 || height < 10) return;

      // Ask background to open sidepanel and pass bounds
      chrome.runtime.sendMessage({ action: "open_sidepanel" }, () => {
        // Wait a brief moment for the sidepanel to initialize
        setTimeout(() => {
          chrome.runtime.sendMessage({
            action: "process_crop_bounds",
            bounds: {
              x: x,
              y: y,
              width: width,
              height: height,
              devicePixelRatio: window.devicePixelRatio || 1
            },
            source: "crop"
          });
        }, 300);
      });
    });
  }

  // Initialize extension elements once the document is loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initFAB);
  } else {
    initFAB();
  }

  // Listen for messaging events from sidepanel
  chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "trigger_crop") {
      startCropSelection();
      sendResponse({ success: true });
    } else if (request.action === "trigger_video_capture") {
      captureVideoFrame();
      sendResponse({ success: true });
    }
  });

})();
