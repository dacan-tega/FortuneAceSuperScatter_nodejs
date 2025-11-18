// Test actual spin result after fixes
const axios = require('axios');

async function testSpin() {
    try {
        console.log('🎰 Testing spin with hardcoded reel...\n');
        
        const response = await axios.post('http://localhost:3000/api/fortuneacesuperscatter/spin', {
            token: 'test-token',
            bet_level: 1,
            bet_size: 1
        });
        
        const data = response.data.data;
        
        console.log('=== RESULT ANALYSIS ===');
        console.log('\n📊 Result string:');
        console.log(data.result);
        
        console.log('\n📊 Total_result_rep string:');
        console.log(data.total_result_rep);
        
        // Parse iterations
        const iterations = data.result.split('#').filter(Boolean);
        console.log(`\n✓ Number of iterations: ${iterations.length}`);
        
        iterations.forEach((iter, index) => {
            const fields = iter.split(';');
            console.log(`\n--- Iteration ${index} ---`);
            console.log(`dataIndex: ${fields[0]}`);
            console.log(`multiplier (field 7): ${fields[6]}`);
            console.log(`winCount (field 8): ${fields[7]}`);
            console.log(`winSymbol (field 10): ${fields[9]}`);
            console.log(`Has # at end: ${iter !== iterations[iterations.length - 1] || data.result.endsWith('#')}`);
        });
        
        console.log('\n=== METADATA ===');
        console.log(`drop_normal: ${data.drop_normal}`);
        console.log(`total_multi: ${data.total_multi}`);
        console.log(`win_amount: ${data.win_amount}`);
        
        console.log('\n=== VALIDATION ===');
        const phpExpected = {
            iterations: 2,
            firstDataIndex: '0/2',
            secondDataIndex: '1/2',
            firstMultiplier: 1,
            secondMultiplier: 2,
            dropNormal: 1,
            finalTotalMulti: 2,
            hasHashAfterFirst: true,
            hasHashAfterSecond: false
        };
        
        const firstFields = iterations[0].split(';');
        const secondFields = iterations.length > 1 ? iterations[1].split(';') : null;
        
        console.log('✓ Iterations count:', iterations.length === phpExpected.iterations ? '✅ PASS' : '❌ FAIL');
        console.log('✓ First dataIndex:', firstFields[0] === phpExpected.firstDataIndex ? '✅ PASS' : `❌ FAIL (got ${firstFields[0]})`);
        if (secondFields) {
            console.log('✓ Second dataIndex:', secondFields[0] === phpExpected.secondDataIndex ? '✅ PASS' : `❌ FAIL (got ${secondFields[0]})`);
            console.log('✓ Second multiplier:', secondFields[6] === phpExpected.secondMultiplier.toString() ? '✅ PASS' : `❌ FAIL (got ${secondFields[6]})`);
        }
        console.log('✓ First has #:', data.result.includes('#') ? '✅ PASS' : '❌ FAIL');
        console.log('✓ Last NO #:', !data.result.endsWith('#') ? '✅ PASS' : '❌ FAIL');
        console.log('✓ drop_normal:', data.drop_normal === phpExpected.dropNormal ? '✅ PASS' : `❌ FAIL (got ${data.drop_normal})`);
        console.log('✓ total_multi:', data.total_multi === phpExpected.finalTotalMulti ? '✅ PASS' : `❌ FAIL (got ${data.total_multi})`);
        
    } catch (error) {
        console.error('❌ Error:', error.message);
        if (error.response) {
            console.error('Response:', error.response.data);
        }
    }
}

testSpin();
