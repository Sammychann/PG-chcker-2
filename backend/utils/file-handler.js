const fs = require('fs-extra');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const config = require('../config/config');

class FileHandler {
    constructor() {
        this.ensureDirectories();
    }

    /**
     * Ensure all required directories exist
     */
    async ensureDirectories() {
        await fs.ensureDir(config.REPOSITORY_PATH);
        await fs.ensureDir(config.METADATA_PATH);
        await fs.ensureDir(config.TEMP_PATH);
    }

    /**
     * Save file to repository
     */
    async saveToRepository(file) {
        const fileId = uuidv4();
        const ext = path.extname(file.originalname);
        const filename = `${fileId}${ext}`;
        const filePath = path.join(config.REPOSITORY_PATH, filename);
        
        // Copy file to repository
        await fs.move(file.path, filePath, { overwrite: true });
        
        // Create metadata
        const metadata = {
            id: fileId,
            originalName: file.originalname,
            filename: filename,
            path: filePath,
            size: file.size,
            uploadDate: new Date().toISOString(),
            extension: ext
        };
        
        // Save metadata
        await this.saveMetadata(fileId, metadata);
        
        return metadata;
    }

    /**
     * Save metadata to JSON file
     */
    async saveMetadata(fileId, metadata) {
        const metadataPath = path.join(config.METADATA_PATH, `${fileId}.json`);
        await fs.writeJson(metadataPath, metadata, { spaces: 2 });
    }

    /**
     * Get metadata for a file
     */
    async getMetadata(fileId) {
        const metadataPath = path.join(config.METADATA_PATH, `${fileId}.json`);
        
        if (await fs.pathExists(metadataPath)) {
            return await fs.readJson(metadataPath);
        }
        
        return null;
    }

    /**
     * Get all repository documents
     */
    async getAllDocuments() {
        const metadataFiles = await fs.readdir(config.METADATA_PATH);
        const documents = [];
        
        for (const file of metadataFiles) {
            if (file.endsWith('.json')) {
                const metadata = await fs.readJson(path.join(config.METADATA_PATH, file));
                documents.push(metadata);
            }
        }
        
        // Sort by upload date (newest first)
        documents.sort((a, b) => new Date(b.uploadDate) - new Date(a.uploadDate));
        
        return documents;
    }

    /**
     * Delete document from repository
     */
    async deleteDocument(fileId) {
        const metadata = await this.getMetadata(fileId);
        
        if (!metadata) {
            throw new Error('Document not found');
        }
        
        // Delete file
        await fs.remove(metadata.path);
        
        // Delete metadata
        const metadataPath = path.join(config.METADATA_PATH, `${fileId}.json`);
        await fs.remove(metadataPath);
        
        return true;
    }

    /**
     * Get all document files in repository
     */
    async getRepositoryFiles() {
        const files = await fs.readdir(config.REPOSITORY_PATH);
        return files
            .filter(file => !file.startsWith('.'))
            .map(file => path.join(config.REPOSITORY_PATH, file));
    }

    /**
     * Validate file type
     */
    isValidFileType(filename) {
        const ext = path.extname(filename).toLowerCase();
        return config.FILE_LIMITS.ALLOWED_TYPES.includes(ext);
    }

    /**
     * Clean temp directory
     */
    async cleanTemp() {
        await fs.emptyDir(config.TEMP_PATH);
    }
}

module.exports = new FileHandler();
