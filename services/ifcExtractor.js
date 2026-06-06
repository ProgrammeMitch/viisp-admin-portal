const WebIFC = require('web-ifc');
const fs = require('fs');
const path = require('path');

// Initialize the IFC API
const ifcApi = new WebIFC.IfcAPI();

/**
 * Initializes the WASM engine required by web-ifc in a Node environment.
 */
async function initializeEngine() {
    // In Node.js, web-ifc automatically locates the correct web-ifc-node.wasm file.
    // We strictly avoid SetWasmPath() here to prevent the "double path" crash.
    await ifcApi.Init();
}

/**
 * Extracts metadata from all IfcFurnishingElements inside an IFC file.
 * @param {string} filePath - The local path to the uploaded .ifc file
 * @returns {Array} - An array of clean JSON objects containing the FF&E metadata
 */
async function extractFFEData(filePath) {
    await initializeEngine();

    console.log(`[Extractor] Loading IFC file into memory...`);
    const fileData = fs.readFileSync(filePath);

    // Open the model in the web-ifc memory space
    const modelID = ifcApi.OpenModel(new Uint8Array(fileData));

    // Find all Furniture elements (Entity type ID: 3121006156)
    const furnitureLineIDs = ifcApi.GetLineIDsWithType(modelID, WebIFC.IFCFURNISHINGELEMENT);
    const furnitureCount = furnitureLineIDs.size();

    console.log(`[Extractor] Found ${furnitureCount} IfcFurnishingElements. Harvesting Psets...`);

    const extractedCatalog = [];

    for (let i = 0; i < furnitureCount; i++) {
        const id = furnitureLineIDs.get(i);

        // 1. Get the base element (Name, GlobalId, Description)
        const element = ifcApi.GetLine(modelID, id);

        // Setup our clean output object
        const ffeItem = {
            ifcId: element.GlobalId.value,
            name: element.Name ? element.Name.value : "Unknown Furniture",
            category: "FF&E",
            metadata: {} // We will dump all Pset parameters in here
        };

        // 2. Traverse the relationship tree to get all associated Property Sets
        // NEW: We MUST use 'await' here because web-ifc needs a microsecond to query the relations
        const psets = await ifcApi.properties.getPropertySets(modelID, id, true);

        // 3. Map the complex IFC data structure into a flat JSON object
        // NEW: The safety check. Only loop if psets actually exists and is a valid array.
        if (psets && Array.isArray(psets)) {
            psets.forEach(pset => {
                // Ensure HasProperties exists and is an array before looping
                if (pset.HasProperties && Array.isArray(pset.HasProperties)) {
                    pset.HasProperties.forEach(prop => {
                        if (prop.Name && prop.NominalValue) {
                            const propName = prop.Name.value;
                            const propValue = prop.NominalValue.value;

                            // Clean up strings (IFC sometimes wraps strings in extra formatting)
                            ffeItem.metadata[propName] = propValue;
                        }
                    });
                }
            });
        }

        extractedCatalog.push(ffeItem);
    }

    // Always close the model to free up the server's RAM!
    ifcApi.CloseModel(modelID);

    return extractedCatalog;
}

module.exports = { extractFFEData };