const { exec } = require('child_process');
const path = require('path');
const fs = require('fs');
const gltfPipeline = require('gltf-pipeline');
const processGlb = gltfPipeline.processGlb;

// Point to the IfcConvert binary we just downloaded
const IFC_CONVERT_PATH = path.join(__dirname, '../bin/IfcConvert.exe');

/**
 * Converts an IFC file to a Draco-compressed GLB.
 * @param {string} inputIfcPath - Path to the raw .ifc file
 * @param {string} outputFileName - The desired name of the final .glb (e.g., 'desk_123')
 * @returns {string} - The path to the final optimized .glb file
 */
async function convertAndCompress(inputIfcPath, outputFileName) {
    const tempGlbPath = path.join(__dirname, `../temp/${outputFileName}_raw.glb`);
    const finalGlbPath = path.join(__dirname, `../temp/${outputFileName}.glb`);

    console.log(`[Converter] Firing up IfcConvert for ${outputFileName}...`);

    return new Promise((resolve, reject) => {
        // 1. Execute IfcConvert (IFC -> GLB)
        // The -y flag overwrites existing files, and --use-element-guids keeps the IDs intact
        const command = `"${IFC_CONVERT_PATH}" "${inputIfcPath}" "${tempGlbPath}" -y --use-element-guids`;

        exec(command, async (error, stdout, stderr) => {
            if (error) {
                console.error(`[Converter] IfcConvert Failed:`, stderr);
                return reject(error);
            }

            console.log(`[Converter] Raw GLB generated. Applying Draco Compression...`);

            try {
                // 2. Read the raw GLB into memory
                const glb = fs.readFileSync(tempGlbPath);

                // 3. Apply Draco Compression using gltf-pipeline
                const results = await processGlb(glb, {
                    dracoOptions: {
                        compressionLevel: 7 // 0-10 (7 is the industry sweet spot for WebXR)
                    }
                });

                // 4. Save the highly compressed file
                fs.writeFileSync(finalGlbPath, results.glb);
                console.log(`[Converter] Success! Compressed GLB saved at ${finalGlbPath}`);

                // 5. Clean up the heavy raw file to save server space
                fs.unlinkSync(tempGlbPath);

                resolve(finalGlbPath);
            } catch (compressionError) {
                console.error(`[Converter] Draco Compression Failed:`, compressionError);
                reject(compressionError);
            }
        });
    });
}

module.exports = { convertAndCompress };