const path = require('path');

module.exports = {
    // Server configuration
    PORT: process.env.PORT || 3000,
    HOST: process.env.HOST || 'localhost',
    
    // Repository paths
    REPOSITORY_PATH: path.join(__dirname, '../../repository/documents'),
    METADATA_PATH: path.join(__dirname, '../../repository/metadata'),
    TEMP_PATH: path.join(__dirname, '../../temp'),
    
    // Algorithm configuration
    RABIN_KARP: {
        BASE: 256,
        PRIME: 101,
        WINDOW_SIZE: 10
    },
    
    KMP: {
        MIN_PATTERN_LENGTH: 5
    },
    
    // Plagiarism detection thresholds
    THRESHOLDS: {
        HIGH_SIMILARITY: 70,      // >70% is high plagiarism
        MEDIUM_SIMILARITY: 40,    // 40-70% is medium
        LOW_SIMILARITY: 20,       // <20% is low
        MIN_REPORTABLE: 15        // Only report matches >15%
    },
    
    // File upload limits
    FILE_LIMITS: {
        MAX_SIZE: 10 * 1024 * 1024,  // 10MB
        ALLOWED_TYPES: ['.txt', '.pdf', '.docx', '.doc']
    },
    
    // Processing configuration
    PROCESSING: {
        NORMALIZE_WHITESPACE: true,
        CASE_SENSITIVE: false,
        MIN_WORD_LENGTH: 3,
        CHUNK_SIZE: 1000  // For large documents
    }
};
