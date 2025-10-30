const config = require('../config/config');

class KMP {
    constructor() {
        this.minPatternLength = config.KMP.MIN_PATTERN_LENGTH;
    }

    /**
     * Build failure function (LPS array) for KMP algorithm
     */
    buildFailureFunction(pattern) {
        const lps = new Array(pattern.length).fill(0);
        let length = 0;
        let i = 1;

        while (i < pattern.length) {
            if (pattern[i] === pattern[length]) {
                length++;
                lps[i] = length;
                i++;
            } else {
                if (length !== 0) {
                    length = lps[length - 1];
                } else {
                    lps[i] = 0;
                    i++;
                }
            }
        }

        return lps;
    }

    /**
     * Search for pattern in text using KMP algorithm
     */
    search(text, pattern) {
        const positions = [];
        
        if (!text || !pattern || pattern.length === 0) {
            return positions;
        }

        const lps = this.buildFailureFunction(pattern);
        let i = 0; // index for text
        let j = 0; // index for pattern

        while (i < text.length) {
            if (pattern[j] === text[i]) {
                i++;
                j++;
            }

            if (j === pattern.length) {
                positions.push(i - j);
                j = lps[j - 1];
            } else if (i < text.length && pattern[j] !== text[i]) {
                if (j !== 0) {
                    j = lps[j - 1];
                } else {
                    i++;
                }
            }
        }

        return positions;
    }

    /**
     * Find all matches using KMP algorithm
     */
    findMatches(sourceText, comparisonText) {
        const matches = [];
        
        if (!sourceText || !comparisonText) {
            return matches;
        }

        const sourceWords = sourceText.split(/\s+/);
        const comparisonWords = comparisonText.split(/\s+/);
        
        // Try different window sizes
        for (let windowSize = 15; windowSize >= this.minPatternLength; windowSize--) {
            if (sourceWords.length < windowSize) continue;
            
            for (let i = 0; i <= sourceWords.length - windowSize; i++) {
                const pattern = sourceWords.slice(i, i + windowSize).join(' ');
                const comparisonStr = comparisonWords.join(' ');
                
                const positions = this.search(comparisonStr, pattern);
                
                if (positions.length > 0) {
                    const existingMatch = matches.find(m => 
                        m.matchedText === pattern || 
                        pattern.includes(m.matchedText) ||
                        m.matchedText.includes(pattern)
                    );
                    
                    if (!existingMatch) {
                        matches.push({
                            matchedText: pattern,
                            algorithm: 'KMP',
                            startPosition: i,
                            endPosition: i + windowSize,
                            wordCount: windowSize,
                            occurrences: positions.length,
                            confidenceScore: 90 + (windowSize / 15 * 10),
                            description: `Found ${positions.length} occurrence(s) of ${windowSize}-word sequence`
                        });
                    }
                }
            }
        }

        return matches;
    }

    /**
     * Calculate similarity percentage
     */
    calculateSimilarity(sourceText, comparisonText) {
        const matches = this.findMatches(sourceText, comparisonText);
        
        if (matches.length === 0) {
            return 0;
        }

        const totalWords = sourceText.split(/\s+/).length;
        const matchedWords = matches.reduce((sum, match) => sum + match.wordCount, 0);
        
        return Math.min(100, (matchedWords / totalWords) * 100);
    }
}

module.exports = KMP;
