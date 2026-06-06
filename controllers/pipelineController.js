const path = require('path');
const crypto = require('crypto');
const { extractFFEData } = require('../services/ifcExtractor');
const { convertAndCompress } = require('../services/glbConverter');

/**
 * Handles the uploaded IFC file, runs both extraction engines, 
 * and returns the structured data for human verification.
 */
async function processUploadedIFC(req, res) {
    console.log(`\n[Pipeline] Incoming IFC file detected: ${req.file.originalname}`);

    try {
        const uploadedFilePath = req.file.path;

        // 1. Generate our unified Primary Key (e.g., "furn_8f72b1")
        const uniqueHash = crypto.randomBytes(3).toString('hex');
        const databaseId = `furn_${uniqueHash}`;

        // 2. Fire up the Metadata Extractor
        console.log(`[Pipeline] Step 1: Extracting BIM Metadata...`);
        const extractedCatalog = await extractFFEData(uploadedFilePath);

        // Assuming Springfield uploads one furniture family at a time, we grab the primary item
        const primaryData = extractedCatalog[0] || {
            name: "Unknown Configuration",
            metadata: {}
        };

        // 3. Fire up the Visual Harvester
        console.log(`[Pipeline] Step 2: Converting Geometry for ${databaseId}...`);
        const finalGlbPath = await convertAndCompress(uploadedFilePath, databaseId);

// 4. Structure the final object (The Marriage)
        const meta = primaryData.metadata; // Shortcut to the raw data

        const proposedDatabaseEntry = {
            id: databaseId,
            type: "Item",
            name: meta.Name || "Unknown Configuration",
            manufacturer: meta.Manufacturer || "Springfield Internal",
            dimensions: {
                // Cast a wider net for IFC naming conventions
                width: meta.Width || meta.NominalWidth || meta.Length || "Unknown",
                depth: meta.Depth || meta.NominalDepth || meta.NominalLength || "Unknown",
                height: meta.Height || meta.NominalHeight || "Unknown"
            },
            _tempGlbPath: finalGlbPath, 
            rawMetadata: meta
        };

        console.log(`[Pipeline] Success! Awaiting human verification.`);

        // 5. Send the structured data BACK to the browser for the Admin to review
        res.status(200).json({
            status: "success",
            message: "Extraction complete. Please verify the data.",
            data: proposedDatabaseEntry
        });

    } catch (error) {
        console.error(`[Pipeline] Critical Failure:`, error);
        res.status(500).json({ status: "error", message: error.message });
    }
}

module.exports = { processUploadedIFC };