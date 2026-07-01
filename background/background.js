// Allow the side panel to open when clicking the extension icon in the toolbar
// Also programmatically inject content scripts into open tabs on load/install
chrome.runtime.onInstalled.addListener(async () => {
  if (chrome.sidePanel) {
    chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true })
      .catch((error) => console.error("Error setting panel behavior:", error));
  }

  // Inject content scripts into all compatible active tabs so the user doesn't need to refresh
  try {
    const manifest = chrome.runtime.getManifest();
    const contentScripts = manifest.content_scripts;
    
    if (contentScripts && contentScripts.length > 0) {
      const tabs = await chrome.tabs.query({ url: "<all_urls>" });
      for (const tab of tabs) {
        // Skip system/restricted pages
        if (
          !tab.url || 
          tab.url.startsWith('chrome://') || 
          tab.url.startsWith('chrome-extension://') ||
          tab.url.startsWith('edge://') || 
          tab.url.startsWith('about:') ||
          tab.url.startsWith('https://chrome.google.com/webstore')
        ) {
          continue;
        }

        // Inject JS files
        chrome.scripting.executeScript({
          target: { tabId: tab.id },
          files: contentScripts[0].js
        }).catch(err => console.log(`Script injection skipped on tab ${tab.id}:`, err.message));

        // Inject CSS files
        if (contentScripts[0].css) {
          chrome.scripting.insertCSS({
            target: { tabId: tab.id },
            files: contentScripts[0].css
          }).catch(err => console.log(`CSS injection skipped on tab ${tab.id}:`, err.message));
        }
      }
    }
  } catch (err) {
    console.error("Failed to run programmatic script injection on install:", err);
  }
});

// Listen for messages from content scripts or the side panel
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "open_sidepanel") {
    const tabId = sender.tab ? sender.tab.id : request.tabId;
    if (tabId) {
      chrome.sidePanel.open({ tabId })
        .then(() => sendResponse({ success: true }))
        .catch((error) => {
          console.error("Error opening side panel:", error);
          sendResponse({ success: false, error: error.message });
        });
      return true; // Keep message channel open for asynchronous response
    }
  }

  if (request.action === "capture_tab") {
    // Capture the visible area of the currently active window/tab
    chrome.tabs.captureVisibleTab(null, { format: "png" }, (dataUrl) => {
      if (chrome.runtime.lastError) {
        console.error("Capture failed:", chrome.runtime.lastError);
        sendResponse({ error: chrome.runtime.lastError.message });
      } else {
        sendResponse({ dataUrl: dataUrl });
      }
    });
    return true; // Keep message channel open
  }
});
