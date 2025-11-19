const http = require('http');
const fs = require('fs');
const { randomUUID } = require('crypto');

// Configuration
const API_URL = 'http://localhost:8000/api/fortuneacesuperscatter/v1';
let TOKEN = null; // Will be generated dynamically
const TEST_ROUNDS = 100; // Test với 100 spins
const SPIN_DATA = {
    "action": "spin",
    "betLevel": 1.0,
    "betSize": 1.0
};

// Test player configuration
const TEST_PLAYER = {
    player_uuid: randomUUID(),
    user_name: `rtp_test_${Date.now()}`,
    balance: 10000,
    is_seamless: true,
    isDemo: true,
    rtp_value: 0.97,
    betSetting: {
        minBet: 0.1,
        maxBet: 3000,
        baseBet: 1.0,
        rtp: 0.97,
        betSizes: [0.1, 0.5, 1, 2.5, 5, 10]
    }
};

// Function to create test player and get token
async function createTestPlayerAndGetToken() {
    return new Promise((resolve, reject) => {
        const launchData = JSON.stringify({
            player_uuid: TEST_PLAYER.player_uuid,
            user_name: TEST_PLAYER.user_name,
            balance: TEST_PLAYER.balance,
            is_seamless: TEST_PLAYER.is_seamless,
            isDemo: TEST_PLAYER.isDemo,
            rtp_value: TEST_PLAYER.rtp_value,
            betSetting: TEST_PLAYER.betSetting
        });

        const options = {
            hostname: 'localhost',
            port: 8000,
            path: '/api/fortuneacesuperscatter/v1/game/launch',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(launchData)
            }
        };

        const req = http.request(options, (res) => {
            let data = '';
            res.on('data', (chunk) => data += chunk);
            res.on('end', () => {
                try {
                    const response = JSON.parse(data);
                    if (response.success && response.data && response.data.token) {
                        console.log(`✅ Test player created: ${TEST_PLAYER.user_name}`);
                        console.log(`🎫 Token generated successfully`);
                        console.log(`💰 Starting balance: ${TEST_PLAYER.balance}`);
                        resolve(response.data.token);
                    } else {
                        reject(new Error(`Failed to create test player: ${response.message || 'Unknown error'}`));
                    }
                } catch (error) {
                    reject(new Error(`Invalid response: ${error.message}`));
                }
            });
        });

        req.on('error', (error) => {
            reject(new Error(`Request failed: ${error.message}`));
        });

        req.write(launchData);
        req.end();
    });
}

// Function to check current balance
async function checkBalance() {
    return new Promise((resolve, reject) => {
        const data = JSON.stringify({ action: "check_balance" });

        const options = {
            hostname: 'localhost',
            port: 8000,
            path: '/api/fortuneacesuperscatter/v1/game/action',
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
                'Authorization': `Bearer ${TOKEN}`,
                'Content-Length': Buffer.byteLength(data)
            }
        };

        const req = http.request(options, (res) => {
            let responseData = '';
            res.on('data', (chunk) => responseData += chunk);
            res.on('end', () => {
                try {
                    const response = JSON.parse(responseData);
                    if (response.success && response.data) {
                        resolve(response.data.balance || 0);
                    } else {
                        resolve(0);
                    }
                } catch (error) {
                    resolve(0);
                }
            });
        });

        req.on('error', () => resolve(0));
        req.write(data);
        req.end();
    });
}

// Function to make API request
function makeRequest(data) {
  return new Promise((resolve, reject) => {
    const postData = JSON.stringify(data);
    
    const options = {
      hostname: 'localhost',
      port: 8000,
      path: '/api/fortuneacesuperscatter/v1',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Ncash-token': TOKEN,
        'Content-Length': Buffer.byteLength(postData)
      }
    };

    const req = http.request(options, (res) => {
      let responseData = '';

      res.on('data', (chunk) => {
        responseData += chunk;
      });

      res.on('end', () => {
        console.log('Response Status:', res.statusCode);
        console.log('Response Data:', responseData);
        try {
          const result = JSON.parse(responseData);
          resolve({ data: result, status: res.statusCode });
        } catch (error) {
          reject(new Error(`Failed to parse JSON: ${error.message}`));
        }
      });
    });

    req.on('error', (error) => {
      reject(error);
    });

    req.write(postData);
    req.end();
  });
}

// Results storage
let results = {
    spins: [],
    totalBet: 0,
    totalWin: 0,
    winningSpins: 0,
    maxWin: 0,
    freeSpinActive: 0,     // Đổi từ bonusRounds thành freeSpinActive
    freeSpinTriggers: 0,
    scatterWins: 0,        // Thêm scatter wins
    payouts: [],
    errors: []
};

// Sleep function
const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Progress bar
function showProgress(current, total) {
    const percentage = Math.round((current / total) * 100);
    const progressBar = '█'.repeat(Math.floor(percentage / 2)) + '░'.repeat(50 - Math.floor(percentage / 2));
    process.stdout.write(`\r[${progressBar}] ${percentage}% (${current}/${total})`);
}

// Main test function
async function runRTPTest() {
    console.log('🎰 Starting Fortune Ace Super Scatter RTP Test');
    console.log(`📊 Testing ${TEST_ROUNDS} spins with bet: ${SPIN_DATA.betamount} x ${SPIN_DATA.cpl}`);
    console.log('⏳ Please wait...\n');

    const startTime = Date.now();

    for (let i = 1; i <= TEST_ROUNDS; i++) {
        try {
            let response = await makeRequest(SPIN_DATA);
            
            // Handle rate limiting first
            if (response.status === 429) {
                console.log(`\n⚠️  Rate limited at round ${i}, waiting 5 seconds...`);
                await sleep(5000); // Wait 5 seconds when rate limited
                
                // Retry the request
                try {
                    let retryResponse = await makeRequest(SPIN_DATA);
                    if (retryResponse.status === 429) {
                        console.log(`❌ Still rate limited after retry, increasing delay...`);
                        await sleep(10000); // Wait 10 more seconds
                        let finalResponse = await makeRequest(SPIN_DATA);
                        if (finalResponse.status === 429) {
                            console.log(`❌ Max retries exceeded for round ${i}`);
                            results.errors.push(`Round ${i}: Max retries exceeded due to rate limiting`);
                            continue;
                        }
                        response = finalResponse;
                    } else {
                        response = retryResponse;
                    }
                } catch (retryError) {
                    console.log(`❌ Retry failed: ${retryError.message}`);
                    results.errors.push(`Round ${i}: ${retryError.message}`);
                    continue;
                }
            }
            
            if (response.data.success) {
                const data = response.data.data;
                const betAmount = data.bet_amount || (SPIN_DATA.betamount * SPIN_DATA.cpl);
                const winAmount = data.win_amount || 0;
                const winMulti = data.win_multi || 0;
                
                // Store spin result
                const spinResult = {
                    round: i,
                    betAmount: betAmount,
                    winAmount: winAmount,
                    winMulti: winMulti,
                    profit: winAmount - betAmount,
                    freeMode: data.freemode || data.free_mode || false,
                    freeNum: data.free_num || 0,
                    countScatter: data.pull?.CountScatter || data.count_scatter || 0,
                    isFreeSpin: (data.freemode || data.free_mode) || (data.free_num && data.free_num !== 0),
                    multiplier: data.total_multi || 1,
                    symbols: data.pull?.SlotIcons || [],
                    result: data.result || ''
                };

                results.spins.push(spinResult);
                results.totalBet += betAmount;
                results.totalWin += winAmount;
                results.payouts.push(winAmount);
                
                if (winAmount > 0) {
                    results.winningSpins++;
                }
                
                if (winAmount > results.maxWin) {
                    results.maxWin = winAmount;
                }
                
                // Track FreeSpin active (khi đang trong freespin mode)
                if (spinResult.isFreeSpin) {
                    results.freeSpinActive++;
                    console.log(`\n🎁 [FREESPIN ACTIVE] Round ${i}: freemode=${spinResult.freeMode}, free_num=${spinResult.freeNum}`);
                }
                
                // Track FreeSpin triggers (khi có scatter >= 3 để trigger freespin)
                if (spinResult.countScatter >= 3) {
                    results.freeSpinTriggers++;
                    results.scatterWins++;
                    console.log(`\n🎰 [FREESPIN TRIGGER] Round ${i}: ${spinResult.countScatter} scatters detected!`);
                }
                
            } else {
                results.errors.push({
                    round: i,
                    error: response.data.message || 'Unknown error'
                });
            }
            
            // Show progress
            showProgress(i, TEST_ROUNDS);
            
            // Tăng delay để tránh rate limit
            await sleep(200); // 200ms delay để tránh 429 errors
            
        } catch (error) {
            results.errors.push({
                round: i,
                error: error.message,
                status: error.status || 'Unknown',
                data: error.data || 'No additional data'
            });
            console.log(`\n❌ Error on round ${i}: ${error.message}`);
        }
    }

    const endTime = Date.now();
    const duration = (endTime - startTime) / 1000;

    console.log('\n\n✅ Test completed!');
    console.log(`⏰ Duration: ${duration.toFixed(2)} seconds`);
    
    // Generate report
    generateReport(duration);
}

// Calculate standard deviation
function calculateStandardDeviation(values) {
    const mean = values.reduce((sum, val) => sum + val, 0) / values.length;
    const squaredDiffs = values.map(val => Math.pow(val - mean, 2));
    const avgSquaredDiff = squaredDiffs.reduce((sum, val) => sum + val, 0) / values.length;
    return Math.sqrt(avgSquaredDiff);
}

// Generate win distribution
function generateWinDistribution(payouts) {
    const distribution = {
        noWin: 0,      // 0x
        smallWin: 0,   // 0.1x - 2x
        mediumWin: 0,  // 2x - 10x
        bigWin: 0,     // 10x - 50x
        megaWin: 0     // 50x+
    };

    const betAmount = SPIN_DATA.betamount * SPIN_DATA.cpl;

    payouts.forEach(payout => {
        const multiplier = payout / betAmount;
        
        if (multiplier === 0) {
            distribution.noWin++;
        } else if (multiplier <= 2) {
            distribution.smallWin++;
        } else if (multiplier <= 10) {
            distribution.mediumWin++;
        } else if (multiplier <= 50) {
            distribution.bigWin++;
        } else {
            distribution.megaWin++;
        }
    });

    return distribution;
}

// Generate detailed report
function generateReport(duration) {
    const betAmount = SPIN_DATA.betamount * SPIN_DATA.cpl;
    const successfulSpins = results.spins.length;
    
    // Basic calculations
    const rtp = (results.totalWin / results.totalBet) * 100;
    const hitRate = (results.winningSpins / successfulSpins) * 100;
    const volatility = calculateStandardDeviation(results.payouts);
    const maxWinMultiplier = results.maxWin / betAmount;
    const freeSpinActiveFreq = (results.freeSpinActive / successfulSpins) * 100;
    const freeSpinTriggerFreq = successfulSpins > 0 ? successfulSpins / (results.freeSpinTriggers || 1) : 0;
    
    // Win distribution
    const winDistribution = generateWinDistribution(results.payouts);
    
    // Average win
    const avgWin = results.totalWin / successfulSpins;
    const avgWinMultiplier = avgWin / betAmount;
    
    // Generate report
    const report = `
# 🎰 FORTUNE TIGER RTP ANALYSIS REPORT
Generated: ${new Date().toLocaleString()}
Test Duration: ${duration.toFixed(2)} seconds

## 📊 TEST CONFIGURATION
- Total Spins: ${TEST_ROUNDS}
- Successful Spins: ${successfulSpins}
- Failed Spins: ${results.errors.length}
- Bet Amount: ${betAmount.toFixed(2)}
- API Endpoint: ${API_URL}

## 🎯 RTP (Return to Player) ANALYSIS
**Formula: (Total Win / Total Bet) × 100%**

- Total Bet: ${results.totalBet.toFixed(2)}
- Total Win: ${results.totalWin.toFixed(2)}
- **RTP: ${rtp.toFixed(2)}%**

### RTP Evaluation:
${rtp >= 92 && rtp <= 98 ? '✅ GOOD: RTP is within industry standard (92-98%)' : 
  rtp < 92 ? '⚠️ LOW: RTP below industry standard (<92%)' : 
  '⚠️ HIGH: RTP above typical range (>98%)'}

## 🎲 HIT RATE (Win Frequency) ANALYSIS  
**Formula: (Winning Spins / Total Spins) × 100%**

- Winning Spins: ${results.winningSpins}
- **Hit Rate: ${hitRate.toFixed(2)}%**

### Hit Rate Evaluation:
${hitRate >= 15 && hitRate <= 35 ? '✅ GOOD: Hit rate is balanced (15-35%)' : 
  hitRate < 15 ? '⚠️ LOW: Players may find game boring (<15%)' : 
  '⚠️ HIGH: May reduce excitement (>35%)'}

## 📈 VOLATILITY (Risk Level) ANALYSIS
**Formula: Standard Deviation of Payouts**

- Standard Deviation: ${volatility.toFixed(2)}
- Average Payout: ${avgWin.toFixed(2)} (${avgWinMultiplier.toFixed(2)}x)
- **Volatility Level: ${volatility < 1 ? 'LOW' : volatility < 5 ? 'MEDIUM' : 'HIGH'}**

### Volatility Evaluation:
${volatility < 1 ? '📊 LOW VOLATILITY: Frequent small wins, safer for players' :
  volatility < 5 ? '⚖️ MEDIUM VOLATILITY: Balanced risk/reward' :
  '🚀 HIGH VOLATILITY: Rare big wins, high risk/high reward'}

## 🎁 FREESPIN & FEATURE ANALYSIS

### FreeSpin Activity:
- FreeSpin Active Spins: ${results.freeSpinActive}
- **FreeSpin Active Rate: ${freeSpinActiveFreq.toFixed(2)}%**
- FreeSpin Trigger Events: ${results.freeSpinTriggers}
- **FreeSpin Trigger Frequency: ${results.freeSpinTriggers > 0 ? `1 in ${freeSpinTriggerFreq.toFixed(0)} spins` : 'No triggers'}**

### Scatter Analysis:
- Scatter Wins (3+ scatters): ${results.scatterWins}
- Scatter Win Rate: ${((results.scatterWins / successfulSpins) * 100).toFixed(2)}%

### Evaluation:
${results.freeSpinActive > 0 ? '✅ FREESPIN DETECTED: Game has active freespin features' : '⚠️ NO FREESPIN: No freespin activity detected'}
${freeSpinActiveFreq > 10 ? '🔥 HIGH FREESPIN ACTIVITY: Players frequently in freespin mode' : 
  freeSpinActiveFreq > 5 ? '📈 MODERATE FREESPIN ACTIVITY: Balanced freespin engagement' : 
  '📉 LOW FREESPIN ACTIVITY: Consider increasing freespin frequency'}

## 💰 WIN DISTRIBUTION ANALYSIS

### Win Categories:
- **No Win (0x):** ${winDistribution.noWin} spins (${(winDistribution.noWin/successfulSpins*100).toFixed(1)}%)
- **Small Win (0.1-2x):** ${winDistribution.smallWin} spins (${(winDistribution.smallWin/successfulSpins*100).toFixed(1)}%)  
- **Medium Win (2-10x):** ${winDistribution.mediumWin} spins (${(winDistribution.mediumWin/successfulSpins*100).toFixed(1)}%)
- **Big Win (10-50x):** ${winDistribution.bigWin} spins (${(winDistribution.bigWin/successfulSpins*100).toFixed(1)}%)
- **Mega Win (50x+):** ${winDistribution.megaWin} spins (${(winDistribution.megaWin/successfulSpins*100).toFixed(1)}%)

### Maximum Win:
- **Max Win: ${results.maxWin.toFixed(2)} (${maxWinMultiplier.toFixed(2)}x bet)**
- Target Max Win: 1000x - 5000x bet

### Evaluation:
${maxWinMultiplier >= 100 ? '✅ GOOD: Max win potential is attractive' : 
  '⚠️ LOW: Max win may not be exciting enough for players'}

## 🎯 GAME APPEAL ANALYSIS

### Overall Appeal Factors:

1. **RTP Score:** ${rtp >= 94 ? '9/10' : rtp >= 92 ? '7/10' : '5/10'} 
   ${rtp >= 94 ? '(Excellent)' : rtp >= 92 ? '(Good)' : '(Needs Improvement)'}

2. **Hit Rate Score:** ${hitRate >= 20 && hitRate <= 30 ? '9/10' : hitRate >= 15 && hitRate <= 35 ? '7/10' : '5/10'}
   ${hitRate >= 20 && hitRate <= 30 ? '(Perfect Balance)' : hitRate >= 15 && hitRate <= 35 ? '(Good Balance)' : '(Unbalanced)'}

3. **Volatility Score:** ${volatility >= 1 && volatility <= 5 ? '8/10' : volatility < 1 ? '6/10' : '7/10'}
   ${volatility >= 1 && volatility <= 5 ? '(Well Balanced)' : volatility < 1 ? '(Too Safe)' : '(High Risk)'}

4. **Feature Frequency Score:** ${freeSpinTriggerFreq <= 150 ? '9/10' : freeSpinTriggerFreq <= 250 ? '7/10' : '5/10'}
   ${freeSpinTriggerFreq <= 150 ? '(Excellent)' : freeSpinTriggerFreq <= 250 ? '(Good)' : '(Too Rare)'}

5. **Max Win Score:** ${maxWinMultiplier >= 500 ? '10/10' : maxWinMultiplier >= 100 ? '8/10' : maxWinMultiplier >= 50 ? '6/10' : '4/10'}
   ${maxWinMultiplier >= 500 ? '(Exceptional)' : maxWinMultiplier >= 100 ? '(Great)' : maxWinMultiplier >= 50 ? '(Good)' : '(Needs Improvement)'}

### **OVERALL APPEAL RATING: ${
    Math.round(
        (Number(rtp >= 94 ? '9' : rtp >= 92 ? '7' : '5') +
         Number(hitRate >= 20 && hitRate <= 30 ? '9' : hitRate >= 15 && hitRate <= 35 ? '7' : '5') +
         Number(volatility >= 1 && volatility <= 5 ? '8' : volatility < 1 ? '6' : '7') +
         Number(freeSpinTriggerFreq <= 150 ? '9' : freeSpinTriggerFreq <= 250 ? '7' : '5') +
         Number(maxWinMultiplier >= 500 ? '10' : maxWinMultiplier >= 100 ? '8' : maxWinMultiplier >= 50 ? '6' : '4')) / 5
    )
}/10**

## 📋 RECOMMENDATIONS

### For RTP:
${rtp < 92 ? '- Increase base game payouts or bonus frequency' : 
  rtp > 98 ? '- Reduce payouts to maintain profitability' : 
  '- RTP is well balanced'}

### For Hit Rate:
${hitRate < 15 ? '- Add more small wins to increase player engagement' : 
  hitRate > 35 ? '- Reduce frequency of small wins to maintain excitement' : 
  '- Hit rate is well balanced'}

### For Volatility:
${volatility < 1 ? '- Add occasional bigger wins to increase excitement' : 
  volatility > 10 ? '- Add more medium wins to reduce risk' : 
  '- Volatility is appropriately balanced'}

### For Features:
${freeSpinTriggerFreq > 250 ? '- Increase free spin trigger frequency' : 
  '- Feature frequency is acceptable'}

### For Max Win:
${maxWinMultiplier < 100 ? '- Increase maximum win potential to attract players' : 
  '- Max win potential is attractive'}

## 🔍 TECHNICAL DETAILS

### Error Analysis:
- API Errors: ${results.errors.length}
- Success Rate: ${((successfulSpins/TEST_ROUNDS)*100).toFixed(1)}%

### Performance:
- Spins per Second: ${(successfulSpins/duration).toFixed(1)}
- Average Response Time: ${(duration*1000/successfulSpins).toFixed(0)}ms

---
*Report generated by Fortune Ace Super Scatter RTP Analysis Tool*
*Based on ${successfulSpins} actual game spins*
`;

    // Save report to file
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
    const reportFile = `rtp_report_${timestamp}.md`;
    
    fs.writeFileSync(reportFile, report);
    
    // Save raw data
    const dataFile = `rtp_data_${timestamp}.json`;
    fs.writeFileSync(dataFile, JSON.stringify(results, null, 2));
    
    console.log('\n📄 Report generated:');
    console.log(`   - ${reportFile}`);
    console.log(`   - ${dataFile}`);
    
    // Display summary
    console.log('\n📊 QUICK SUMMARY:');
    console.log(`   RTP: ${rtp.toFixed(2)}%`);
    console.log(`   Hit Rate: ${hitRate.toFixed(2)}%`);
    console.log(`   Max Win: ${maxWinMultiplier.toFixed(2)}x`);
    console.log(`   Volatility: ${volatility < 1 ? 'LOW' : volatility < 5 ? 'MEDIUM' : 'HIGH'}`);
    console.log(`   Free Spin Freq: 1 in ${freeSpinTriggerFreq.toFixed(0)}`);
}

// Run the test
runRTPTest().catch(console.error);
