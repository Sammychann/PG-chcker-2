const express = require('express');
const multer = require('multer');
const cors = require('cors');
const path = require('path');
const fs = require('fs-extra');

const config = require('./config/config');
const RabinKarp = require('./algorithms/rabin-karp');
const KMP = require('./algorithms/kmp');
const textExtractor = require('./utils/text-extractor');
const fileHandler = require('./utils/file-handler');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        fs.ensureDirSync(config.TEMP_PATH);
        cb(null, config.TEMP_PATH);
    },
    filename: (req, file, cb) => {
        cb(null, Date.now() + '-' + file.originalname);
    }
});

const upload = multer({
    storage: storage,
    limits: { fileSize: config.FILE_LIMITS.MAX_SIZE },
    fileFilter: (req, file, cb) => {
        if (fileHandler.isValidFileType(file.originalname)) {
            cb(null, true);
        } else {
            cb(new Error('Invalid file type. Only .txt, .pdf, .docx files are allowed.'));
        }
    }
});

// Initialize algorithms
const rabinKarp = new RabinKarp();
const kmp = new KMP();

// ============================================================================
// API ENDPOINTS
// ============================================================================

/**
 * Health check endpoint
 */
app.get('/api/health', (req, res) => {
    res.send('Plagiarism Checker API is running!');
});

/**
 * Upload document to repository
 */
app.post('/api/repository/upload', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const metadata = await fileHandler.saveToRepository(req.file);
        
        // Extract text and add to metadata
        const text = await textExtractor.extractText(metadata.path);
        metadata.wordCount = textExtractor.getWordCount(text);
        metadata.charCount = textExtractor.getCharCount(text);
        
        // Update metadata with text info
        await fileHandler.saveMetadata(metadata.id, metadata);
        
        res.json({
            success: true,
            message: 'File uploaded to repository',
            document: metadata
        });
        
    } catch (error) {
        console.error('Upload error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Get all repository documents
 */
app.get('/api/repository/documents', async (req, res) => {
    try {
        const documents = await fileHandler.getAllDocuments();
        res.json(documents);
    } catch (error) {
        console.error('Error fetching documents:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Delete document from repository
 */
app.delete('/api/repository/documents/:id', async (req, res) => {
    try {
        const { id } = req.params;
        await fileHandler.deleteDocument(id);
        
        res.json({
            success: true,
            message: 'Document deleted successfully'
        });
    } catch (error) {
        console.error('Delete error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Check document against entire repository
 */
app.post('/api/detect-plagiarism-batch', upload.single('document'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        // Extract text from uploaded document
        const uploadedText = await textExtractor.extractText(req.file.path);
        
        // Get all repository files
        const repoFiles = await fileHandler.getRepositoryFiles();
        
        if (repoFiles.length === 0) {
            return res.json({
                success: true,
                message: 'Repository is empty. No documents to compare against.',
                matches: [],
                overallSimilarity: 0
            });
        }

        const allMatches = [];
        
        // Compare against each repository document
        for (const repoFile of repoFiles) {
            try {
                const repoText = await textExtractor.extractText(repoFile);
                
                // Run both algorithms
                const rkMatches = rabinKarp.findMatches(uploadedText, repoText);
                const kmpMatches = kmp.findMatches(uploadedText, repoText);
                
                // Combine matches
                const combinedMatches = [...rkMatches, ...kmpMatches];
                
                // Calculate similarity
                const rkSimilarity = rabinKarp.calculateSimilarity(uploadedText, repoText);
                const kmpSimilarity = kmp.calculateSimilarity(uploadedText, repoText);
                const avgSimilarity = (rkSimilarity + kmpSimilarity) / 2;
                
                // Only include if above minimum threshold
                if (avgSimilarity >= config.THRESHOLDS.MIN_REPORTABLE) {
                    // Get file metadata
                    const fileName = path.basename(repoFile);
                    const fileId = fileName.split('.')[0];
                    const metadata = await fileHandler.getMetadata(fileId);
                    
                    allMatches.push({
                        sourceDocument: metadata ? metadata.originalName : fileName,
                        fileId: fileId,
                        similarityPercentage: avgSimilarity,
                        rabinKarpSimilarity: rkSimilarity,
                        kmpSimilarity: kmpSimilarity,
                        matchCount: combinedMatches.length,
                        matchedSegments: combinedMatches.slice(0, 10), // Top 10 matches
                        uploadDate: metadata ? metadata.uploadDate : 'Unknown'
                    });
                }
            } catch (fileError) {
                console.error(`Error processing ${repoFile}:`, fileError);
            }
        }
        
        // Sort by similarity (highest first)
        allMatches.sort((a, b) => b.similarityPercentage - a.similarityPercentage);
        
        // Determine overall similarity and status
        const topMatch = allMatches.length > 0 ? allMatches[0] : null;
        const overallSimilarity = topMatch ? topMatch.similarityPercentage : 0;
        
        let status = 'Original';
        if (overallSimilarity >= config.THRESHOLDS.HIGH_SIMILARITY) {
            status = 'High Plagiarism Detected';
        } else if (overallSimilarity >= config.THRESHOLDS.MEDIUM_SIMILARITY) {
            status = 'Moderate Similarity Detected';
        } else if (overallSimilarity >= config.THRESHOLDS.LOW_SIMILARITY) {
            status = 'Low Similarity Detected';
        }
        
        // Generate summary
        let summary = `Checked against ${repoFiles.length} repository document(s). `;
        if (allMatches.length === 0) {
            summary += 'No significant matches found.';
        } else {
            summary += `Found ${allMatches.length} document(s) with similarity above ${config.THRESHOLDS.MIN_REPORTABLE}%.`;
        }
        
        // Clean up uploaded file
        await fs.remove(req.file.path);
        
        res.json({
            success: true,
            status: status,
            overallSimilarity: overallSimilarity,
            repositorySize: repoFiles.length,
            matchesFound: allMatches.length,
            topMatch: topMatch,
            matches: allMatches,
            summary: summary,
            uploadedFileName: req.file.originalname,
            timestamp: new Date().toISOString()
        });
        
    } catch (error) {
        console.error('Batch plagiarism detection error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Compare two texts directly (original functionality)
 */
app.post('/api/detect-plagiarism', async (req, res) => {
    try {
        const { sourceText, comparisonText } = req.body;
        
        if (!sourceText || !comparisonText) {
            return res.status(400).json({ error: 'Both sourceText and comparisonText are required' });
        }

        // Normalize texts
        const normalizedSource = textExtractor.normalizeText(sourceText);
        const normalizedComparison = textExtractor.normalizeText(comparisonText);

        // Run both algorithms
        const rkMatches = rabinKarp.findMatches(normalizedSource, normalizedComparison);
        const kmpMatches = kmp.findMatches(normalizedSource, normalizedComparison);

        // Combine matches
        const allMatches = [...rkMatches, ...kmpMatches];

        // Calculate similarity
        const rkSimilarity = rabinKarp.calculateSimilarity(normalizedSource, normalizedComparison);
        const kmpSimilarity = kmp.calculateSimilarity(normalizedSource, normalizedComparison);
        const avgSimilarity = (rkSimilarity + kmpSimilarity) / 2;

        // Determine status
        let status = 'Original';
        if (avgSimilarity >= config.THRESHOLDS.HIGH_SIMILARITY) {
            status = 'High Plagiarism Detected';
        } else if (avgSimilarity >= config.THRESHOLDS.MEDIUM_SIMILARITY) {
            status = 'Moderate Similarity Detected';
        } else if (avgSimilarity >= config.THRESHOLDS.LOW_SIMILARITY) {
            status = 'Low Similarity Detected';
        }

        res.json({
            success: true,
            status: status,
            similarityPercentage: avgSimilarity,
            rabinKarpSimilarity: rkSimilarity,
            kmpSimilarity: kmpSimilarity,
            matches: allMatches,
            matchCount: allMatches.length,
            summary: `Detected ${allMatches.length} matching segment(s) with ${avgSimilarity.toFixed(1)}% overall similarity.`
        });

    } catch (error) {
        console.error('Plagiarism detection error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Extract text from uploaded file
 */
app.post('/api/extract-text', upload.single('file'), async (req, res) => {
    try {
        if (!req.file) {
            return res.status(400).json({ error: 'No file uploaded' });
        }

        const text = await textExtractor.extractText(req.file.path);
        
        // Clean up
        await fs.remove(req.file.path);
        
        res.send(text);
        
    } catch (error) {
        console.error('Text extraction error:', error);
        res.status(500).json({ error: error.message });
    }
});

/**
 * Test endpoints
 */
app.get('/api/test-algorithms-high', async (req, res) => {
    const text1 = "Artificial intelligence represents a paradigm shift in computational methodologies that has fundamentally transformed how we approach complex problem-solving tasks.";
    const text2 = "Artificial intelligence represents a paradigm shift in computational methodologies that has fundamentally transformed how we approach complex problem-solving tasks.";
    
    const normalized1 = textExtractor.normalizeText(text1);
    const normalized2 = textExtractor.normalizeText(text2);
    
    const similarity = (rabinKarp.calculateSimilarity(normalized1, normalized2) + 
                       kmp.calculateSimilarity(normalized1, normalized2)) / 2;
    
    res.json({
        similarityPercentage: similarity,
        summary: 'High similarity test completed'
    });
});

app.get('/api/test-algorithms-low', async (req, res) => {
    const text1 = "Quantum computing utilizes quantum mechanical phenomena such as superposition.";
    const text2 = "Blockchain technology represents a distributed ledger system.";
    
    const normalized1 = textExtractor.normalizeText(text1);
    const normalized2 = textExtractor.normalizeText(text2);
    
    const similarity = (rabinKarp.calculateSimilarity(normalized1, normalized2) + 
                       kmp.calculateSimilarity(normalized1, normalized2)) / 2;
    
    res.json({
        similarityPercentage: similarity,
        summary: 'Low similarity test completed'
    });
});

// ============================================================================
// START SERVER
// ============================================================================

app.listen(config.PORT, () => {
    console.log('='.repeat(60));
    console.log('🔍 Plagiarism Checker Server Started');
    console.log('='.repeat(60));
    console.log(`🌐 Server: http://${config.HOST}:${config.PORT}`);
    console.log(`📁 Repository: ${config.REPOSITORY_PATH}`);
    console.log(`⚙️  Algorithms: Rabin-Karp + KMP`);
    console.log('='.repeat(60));
});

// Error handling
process.on('uncaughtException', (error) => {
    console.error('Uncaught Exception:', error);
});

process.on('unhandledRejection', (reason, promise) => {
    console.error('Unhandled Rejection at:', promise, 'reason:', reason);
});
