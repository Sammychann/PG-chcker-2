const fs = require('fs').promises;
const pdfParse = require('pdf-parse');
const mammoth = require('mammoth');
const path = require('path');

class TextExtractor {
    /**
     * Extract text from various file formats
     */
    async extractText(filePath) {
        const ext = path.extname(filePath).toLowerCase();
        
        try {
            switch (ext) {
                case '.txt':
                    return await this.extractFromTxt(filePath);
                case '.pdf':
                    return await this.extractFromPdf(filePath);
                case '.docx':
                case '.doc':
                    return await this.extractFromDocx(filePath);
                default:
                    throw new Error(`Unsupported file format: ${ext}`);
            }
        } catch (error) {
            throw new Error(`Failed to extract text from ${filePath}: ${error.message}`);
        }
    }

    /**
     * Extract text from .txt files
     */
    async extractFromTxt(filePath) {
        const content = await fs.readFile(filePath, 'utf-8');
        return this.normalizeText(content);
    }

    /**
     * Extract text from PDF files
     */
    async extractFromPdf(filePath) {
        const dataBuffer = await fs.readFile(filePath);
        const data = await pdfParse(dataBuffer);
        return this.normalizeText(data.text);
    }

    /**
     * Extract text from DOCX files
     */
    async extractFromDocx(filePath) {
        const result = await mammoth.extractRawText({ path: filePath });
        return this.normalizeText(result.value);
    }

    /**
     * Normalize text for comparison
     */
    normalizeText(text) {
        if (!text) return '';
        
        // Remove extra whitespace
        text = text.replace(/\s+/g, ' ');
        
        // Remove special characters but keep punctuation
        text = text.replace(/[^\w\s.,!?;:()-]/g, '');
        
        // Convert to lowercase for case-insensitive comparison
        text = text.toLowerCase();
        
        // Trim
        text = text.trim();
        
        return text;
    }

    /**
     * Get word count from text
     */
    getWordCount(text) {
        if (!text) return 0;
        return text.split(/\s+/).filter(word => word.length > 0).length;
    }

    /**
     * Get character count (excluding spaces)
     */
    getCharCount(text) {
        if (!text) return 0;
        return text.replace(/\s/g, '').length;
    }
}

module.exports = new TextExtractor();
