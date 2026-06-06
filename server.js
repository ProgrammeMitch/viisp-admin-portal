const { bucket } = require('./config/firebase');

const express = require('express');
const cors = require('cors');
const multer = require('multer');
const path = require('path');
const fs = require('fs');

const { processUploadedIFC } = require('./controllers/pipelineController');
const { publishToCloud } = require('./controllers/publishController');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public')); // Tells Express to serve your HTML files

// Ensure the 'temp' directory exists so Multer doesn't crash
const tempDir = path.join(__dirname, 'temp');
if (!fs.existsSync(tempDir)) {
    fs.mkdirSync(tempDir);
}

// The path reaching across the hard drive to your VIISP frontend
const VIISP_CATALOG_PATH = path.join(__dirname, '../springfield-vr-planner/public/catalog.json');

// Configure Multer: Tell it exactly where to put incoming files and how to name them
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        cb(null, 'temp/');
    },
    filename: (req, file, cb) => {
        // Create a unique ID for this processing job
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, `viisp-model-${uniqueSuffix}.ifc`);
    }
});

const upload = multer({
    dest: 'temp/',
    limits: { fileSize: 50 * 1024 * 1024 } // 50MB limit for IFC files
});

// --- ENDPOINT: Catch the IFC File ---
app.post('/api/upload-ifc', upload.single('ifcFile'), processUploadedIFC);

// --- ENDPOINT: Confirm & Inject into Firebase/VIISP ---
app.post('/api/publish', publishToCloud);

// Boot the server
app.listen(PORT, () => {
    console.log(`=======================================`);
    console.log(`VIISP Admin Portal Live on Port ${PORT}`);
    console.log(`=======================================`);
});