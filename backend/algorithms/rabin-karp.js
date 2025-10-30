const config = require('../config/config');

class RabinKarp {
    constructor() {
        this.base = config.RABIN_KARP.BASE;
        this.prime = config.RABIN_KARP.PRIME;
        this.windowSize = config.RABIN_KARP.WINDOW_SIZE;
    }

    /**
     * Calculate hash value for a string
     */
    calculateHash(str, length) {
        let hash = 0;
        for (let i = 0; i < length; i++) {
            hash = (hash * this.base + str.charCodeAt(i)) % this.prime;
        }
        return hash;
    }

    /**
     * Recalculate hash using rolling hash technique
     */
    recalculateHash(prevHash, oldChar, newChar, length) {
        let newHash = (prevHash - oldChar.charCodeAt(0) * Math.pow(this.base, length - 1)) % this.prime;
        newHash = (newHash * this.base + newChar.charCodeAt(0)) % this.prime;
        return (newHash + this.prime) % this.prime;
    }

    /**
     * Find all matches using Rabin-Karp algorithm
     */
    findMatches(sourceText, comparisonText) {
        const matches = [];
        
        if (!sourceText || !comparisonText) {
            return matches;
        }

        const sourceWords = sourceText.split(/\s+/);
        const comparisonWords = comparisonText.split(/\s+/);
        
        // Sliding window approach
        for (let windowSize = this.windowSize; windowSize >= 5; windowSize--) {
            if (sourceWords.length < windowSize) continue;
            
            for (let i = 0; i <= sourceWords.length - windowSize; i++) {
                const pattern = sourceWords.slice(i, i + windowSize).join(' ');
                const patternHash = this.calculateHash(pattern, pattern.length);
                
                // Search in comparison text
                for (let j = 0; j <= comparisonWords.length - windowSize; j++) {
                    const text = comparisonWords.slice(j, j + windowSize).join(' ');
                    const textHash = this.calculateHash(text, text.length);
                    
                    if (patternHash === textHash && pattern === text) {
                        const existingMatch = matches.find(m => 
                            m.matchedText === pattern || 
                            pattern.includes(m.matchedText) ||
                            m.matchedText.includes(pattern)
                        );
                        
                        if (!existingMatch) {
                            matches.push({
                                matchedText: pattern,
                                algorithm: 'Rabin-Karp',
                                startPosition: i,
                                endPosition: i + windowSize,
                                wordCount: windowSize,
                                confidenceScore: 95 + (windowSize / this.windowSize * 5),
                                description: `Exact ${windowSize}-word match found`
                            });
                        }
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

module.exports = RabinKarp;
