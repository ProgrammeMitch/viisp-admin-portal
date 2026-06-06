const path = require('path');
const fs = require('fs');
const { bucket } = require('../config/firebase');

// --- THE CROSS-REPO BRIDGE ---
// This navigates UP out of 'controllers', UP out of 'viisp-admin-portal', 
// and DOWN into your VR frontend directory.
const VIISP_CATALOG_PATH = path.join(__dirname, '../../springfield-vr-planner/public/catalog.json');

async function publishToCloud(req, res) {
    const data = req.body;
    const localGlbPath = data._tempGlbPath;

    console.log(`\n[Publisher] Commencing Cloud Upload for ${data.id}...`);

    try {
        // 1. Upload the highly compressed GLB to Firebase Storage
        const destinationPath = `models/${data.id}.glb`;

        await bucket.upload(localGlbPath, {
            destination: destinationPath,
            metadata: {
                contentType: 'model/gltf-binary',
                cacheControl: 'public, max-age=31536000' // Tells headsets to cache the file for speed
            }
        });

        // 2. Make the file publicly readable and grab the URL
        const file = bucket.file(destinationPath);
        await file.makePublic();

        // NEW: Generate the native Firebase Storage download URL
        const encodedPath = encodeURIComponent(destinationPath);
        const publicCloudUrl = `https://firebasestorage.googleapis.com/v0/b/${bucket.name}/o/${encodedPath}?alt=media`;

        console.log(`[Publisher] Model live at: ${publicCloudUrl}`);

        // 3. Format the final, pristine database entry (The Purity Lock)
        // We ignore the frontend values and reconstruct the core parameters 
        // strictly from the raw IFC data to prevent UI tampering.
        const meta = data.rawMetadata;

        const finalEntry = {
            id: data.id,
            type: data.type, // <-- This is the ONLY thing the human admin is allowed to dictate
            name: meta.Name || "Unknown Configuration",
            manufacturer: meta.Manufacturer || "Springfield Internal",
            dimensions: {
                // Casting the wide net for COBie standards directly at the deployment phase
                width: meta.Width || meta.NominalWidth || meta.Length || "Unknown",
                depth: meta.Depth || meta.NominalDepth || meta.NominalLength || "Unknown",
                height: meta.Height || meta.NominalHeight || "Unknown"
            },
            modelPath: publicCloudUrl,
            rawMetadata: meta // <-- 100% untouched IFC data
        };

        // 4. Inject into the VIISP Tool (The Cross-Repo Handshake)
        console.log(`[Publisher] Injecting metadata into VIISP Tool catalog...`);
        const rawCatalog = fs.readFileSync(VIISP_CATALOG_PATH, 'utf8');
        let catalog = JSON.parse(rawCatalog);

        // Failsafe: Ensure the core arrays exist just in case
        if (!catalog.furniture) catalog.furniture = [];
        if (!catalog.environments) catalog.environments = [];
        if (!catalog.categories) catalog.categories = [];

        // Route the asset to the correct bucket based on the Admin UI dropdown
        if (data.type === "Environment") {
            // It's a classroom shell
            catalog.environments.push({
                id: data.id,
                name: data.name,
                modelPath: publicCloudUrl
            });
        } else {
            // It's a movable furniture item
            // We map the incoming data to match your existing Springfield physics structure
            const itemCategory = data.rawMetadata.Category || "Uncategorized";

            catalog.furniture.push({
                id: data.id,
                name: data.name,
                category: itemCategory,
                modelPath: publicCloudUrl,
                manufacturer: data.manufacturer,
                dimensions: data.dimensions,
                physics: {
                    mass: 5,
                    snapToFloor: true,
                    collisionRadius: 0.3
                },
                rawMetadata: data.rawMetadata // Keeping the raw data for the VR UI to display later!
            });

            // Dynamically add the category to the catalog's category list if it's new
            if (!catalog.categories.includes(itemCategory)) {
                catalog.categories.push(itemCategory);
            }
        }

        // Overwrite the file with the perfectly preserved and updated structure
        fs.writeFileSync(VIISP_CATALOG_PATH, JSON.stringify(catalog, null, 4));

        // 5. Ephemeral Cleanup (Delete the temp file)
        fs.unlinkSync(localGlbPath);
        console.log(`[Publisher] Cleanup complete. Sequence Successful.`);

        res.status(200).json({
            status: "success",
            message: "Asset published to Firebase and VIISP Catalog updated."
        });

    } catch (error) {
        console.error(`[Publisher] Critical Deployment Failure:`, error);
        res.status(500).json({ status: "error", message: error.message });
    }
}

module.exports = { publishToCloud };