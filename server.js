const http = require('http');
const fs = require('fs');
const path = require('path');
const { execFile } = require('child_process');

const PORT = 4012;

// Create server
const server = http.createServer((req, res) => {
  // Set CORS headers
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  // Handle preflight OPTIONS request
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    res.end();
    return;
  }

  // GET /status
  if (req.method === 'GET' && req.url === '/status') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ status: 'ok', message: 'OneNote Sync Server is running' }));
    return;
  }

  // POST /sync
  if (req.method === 'POST' && req.url === '/sync') {
    let body = '';
    req.on('data', chunk => {
      body += chunk.toString();
    });

    req.on('end', () => {
      try {
        const data = JSON.parse(body);
        const text = data.text || '';
        const title = data.title || `PicReader Clip - ${new Date().toLocaleTimeString()}`;

        if (!text.trim()) {
          res.writeHead(400, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ error: 'Text content cannot be empty' }));
          return;
        }

        // 1. Create a temporary file in the local workspace directory
        const tempDir = path.join(__dirname, 'temp_clips');
        if (!fs.existsSync(tempDir)) {
          fs.mkdirSync(tempDir);
        }

        const tempFilePath = path.join(tempDir, `clip_${Date.now()}.txt`);
        fs.writeFileSync(tempFilePath, text, 'utf8');

        // 2. Execute PowerShell script
        const psScriptPath = path.join(__dirname, 'sync_onenote.ps1');
        
        // Command to run PowerShell bypass execution policy and run file
        const args = [
          '-NoProfile',
          '-ExecutionPolicy', 'Bypass',
          '-File', psScriptPath,
          '-TextFilePath', tempFilePath,
          '-Title', title
        ];

        console.log(`Running PowerShell sync script for page: "${title}"...`);

        execFile('powershell.exe', args, (error, stdout, stderr) => {
          // Clean up temp file
          try {
            if (fs.existsSync(tempFilePath)) {
              fs.unlinkSync(tempFilePath);
            }
          } catch (cleanupErr) {
            console.error('Failed to delete temp file:', cleanupErr);
          }

          console.log('PowerShell Output:', stdout);
          if (stderr) {
            console.error('PowerShell Error:', stderr);
          }

          if (stdout.includes('SUCCESS:')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              success: true, 
              message: `Saved to OneNote page "${title}" successfully!` 
            }));
          } else {
            // Find error details from output
            let errorMsg = 'Failed to save to OneNote.';
            if (stdout.includes('ERROR:')) {
              errorMsg = stdout.split('ERROR:')[1].trim();
            } else if (stderr) {
              errorMsg = stderr.trim();
            }
            
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ 
              success: false, 
              error: errorMsg 
            }));
          }
        });

      } catch (err) {
        console.error('Failed to parse request JSON:', err);
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid JSON request payload' }));
      }
    });
    return;
  }

  // Not Found
  res.writeHead(404, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ error: 'Endpoint not found' }));
});

// Start Server
server.listen(PORT, '127.0.0.1', () => {
  console.log(`PicReader OneNote Local Sync Server running on http://127.0.0.1:${PORT}`);
});
