// Test script to compare Node.js result with PHP result_example.js

const phpResult = {
    "result": "0/2;symbol_n_1|symbol_n_3|symbol_n_8|symbol_n_8|symbol_n_6|symbol_n_5|symbol_n_6|symbol_n_8|symbol_n_7|symbol_n_1|symbol_n_8|symbol_n_2|symbol_n_4|symbol_s_2|symbol_n_8|symbol_n_7|symbol_n_7|symbol_n_8|symbol_n_5|symbol_n_7|symbol_n_7|symbol_n_5|symbol_n_8|symbol_n_0|symbol_n_7;1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1;0|0|0|0|0|0|0|0|0|0|0|0|2|0|0|0|0|0|0|0|0|0|0|0|0;24;24;1;1;;symbol_n_8;3:2:7:14:10:17:22;0;#1/2;symbol_n_1|symbol_n_3|symbol_n_6|symbol_n_5|symbol_n_6|symbol_n_5|symbol_n_6|symbol_n_5|symbol_n_7|symbol_n_1|symbol_n_2|symbol_n_2|symbol_n_4|symbol_s_2|symbol_n_3|symbol_n_7|symbol_n_7|symbol_n_3|symbol_n_5|symbol_n_7|symbol_n_7|symbol_n_5|symbol_n_3|symbol_n_0|symbol_n_7;1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1|1;0|0|0|0|0|0|0|0|0|0|0|0|2|0|0|0|0|0|0|0|0|0|0|0|0;;;2;0;;;;0;",
    "drop_normal": 1,
    "total_multi": 2
};

// Parse result string to analyze structure
function parseResult(resultString) {
    const parts = resultString.split('#');
    console.log('\n=== PARSED RESULT ===');
    console.log('Total iterations:', parts.length);
    
    parts.forEach((part, index) => {
        if (!part) return;
        
        const fields = part.split(';');
        console.log(`\n--- Iteration ${index} ---`);
        console.log('1. dataIndex:', fields[0]);
        console.log('2. symbols (first 5):', fields[1]?.split('|').slice(0, 5).join('|'));
        console.log('3. lengths (first 5):', fields[2]?.split('|').slice(0, 5).join('|'));
        console.log('4. frames (positions with frame=2):', 
            fields[3]?.split('|')
                .map((f, i) => f === '2' ? i : null)
                .filter(x => x !== null)
        );
        console.log('5. winResultNewVer:', fields[4]);
        console.log('6. winResultTotalNewVer:', fields[5]);
        console.log('7. totalMulti:', fields[6]);
        console.log('8. totalIndexLinesNewVer:', fields[7]);
        console.log('9. IndexLinesNewVer:', fields[8]);
        console.log('10. symbolNameNewVer:', fields[9]);
        console.log('11. positionIndexLinesNewVer:', fields[10]);
        console.log('12. reelOpen:', fields[11]);
        console.log('13. totalPositionSymbolChange:', fields[12]);
    });
}

console.log('=== PHP RESULT EXAMPLE ===');
parseResult(phpResult.result);
console.log('\n=== METADATA ===');
console.log('drop_normal:', phpResult.drop_normal);
console.log('total_multi:', phpResult.total_multi);

console.log('\n=== ANALYSIS ===');
console.log('✓ Iteration 0 (slide 0): Has win, multiplier=1, ends with #');
console.log('✓ Iteration 1 (slide 1): No win (empty fields), multiplier=2, NO #');
console.log('✓ Total slides: 2 (0/2 and 1/2)');
console.log('✓ drop_normal: 1 (only counts iterations with wins)');
console.log('✓ final total_multi: 2 (from last slide)');

console.log('\n=== EXPECTED NODE.JS FORMAT ===');
console.log('Should match PHP exactly with:');
console.log('- Same symbol order and positions');
console.log('- Win amounts as integers (24, not 24.00)');
console.log('- dataIndex format: 0/2 and 1/2');
console.log('- # only after iterations with wins');
