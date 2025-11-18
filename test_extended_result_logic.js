// Test buildExtendedResult logic standalone

function buildExtendedResult(allDropResults, finalReelOnScreen, slide) {
    const resultParts = [];
    
    // Build result for each drop iteration
    for (let i = 0; i < allDropResults.length; i++) {
      const dropResult = allDropResults[i];
      const reelState = dropResult.reelState || [];
      const multiplier = dropResult.multiplier || 1;
      const dropJson = dropResult.dropJson || [];
      
      // 1. dataIndex = "slide/-d-"
      const dataIndex = `${i}/-d-`;
      
      // 2-4. Flatten reel state
      const reelFlat = [];
      const symbolLength = [];
      const symbolFram = [];
      
      for (let r = 0; r < reelState.length; r++) {
        for (let c = reelState[0].length - 1; c >= 0; c--) {
          if (reelState[r][c].indexOf(":") !== -1) {
            const arrExplode = reelState[r][c].split(":");
            reelFlat.push(arrExplode[0]);
            symbolLength.push(arrExplode[1] || "1");
            symbolFram.push(arrExplode[2] || "0");
          } else {
            reelFlat.push(reelState[r][c]);
            symbolLength.push("1");
            symbolFram.push("0");
          }
        }
      }
      
      const implodeReelOnScreen = reelFlat.join("|");
      const implodeSymbolLength = symbolLength.join("|");
      const implodeSymbolFram = symbolFram.join("|");
      
      // 5-6. Win amounts arrays
      const winResultNewVer = [];
      const winResultTotalNewVer = [];
      const symbolNameNewVer = [];
      const positionIndexLinesNewVer = [];
      
      for (const win of dropJson) {
        winResultNewVer.push(Math.round(win.win_total || 0).toString());
        winResultTotalNewVer.push(Math.round(win.win_multi || 0).toString());
        symbolNameNewVer.push(win.name || "");
        
        const positions = win.position || [];
        positionIndexLinesNewVer.push(positions.join(":"));
      }
      
      const totalMulti = multiplier;
      const totalIndexLinesNewVer = dropJson.length;
      const IndexLinesNewVer = "";
      const reelOpen = 0;
      const totalPositionSymbolChange = "";
      
      resultParts.push(
        `${dataIndex};${implodeReelOnScreen};${implodeSymbolLength};${implodeSymbolFram};${winResultNewVer.join("|")};${winResultTotalNewVer.join("|")};${totalMulti};${totalIndexLinesNewVer};${IndexLinesNewVer};${symbolNameNewVer.join("|")};${positionIndexLinesNewVer.join("|")};${reelOpen};${totalPositionSymbolChange}#`
      );
    }
    
    // Always add final state after last iteration
    if (allDropResults.length > 0 || slide > 0) {
      const finalSlide = allDropResults.length;
      
      const multiList = [1, 2, 3, 5];
      const finalMultiplier = multiList[Math.min(finalSlide, multiList.length - 1)];
      
      const dataIndex = `${finalSlide}/-d-`;
      
      const reelFlat = [];
      const symbolLength = [];
      const symbolFram = [];
      
      for (let r = 0; r < finalReelOnScreen.length; r++) {
        for (let c = finalReelOnScreen[0].length - 1; c >= 0; c--) {
          if (finalReelOnScreen[r][c].indexOf(":") !== -1) {
            const arrExplode = finalReelOnScreen[r][c].split(":");
            reelFlat.push(arrExplode[0]);
            symbolLength.push(arrExplode[1] || "1");
            symbolFram.push(arrExplode[2] || "0");
          } else {
            reelFlat.push(finalReelOnScreen[r][c]);
            symbolLength.push("1");
            symbolFram.push("0");
          }
        }
      }
      
      const implodeReelOnScreen = reelFlat.join("|");
      const implodeSymbolLength = symbolLength.join("|");
      const implodeSymbolFram = symbolFram.join("|");
      
      resultParts.push(
        `${dataIndex};${implodeReelOnScreen};${implodeSymbolLength};${implodeSymbolFram};;;${finalMultiplier};0;;;;0;`
      );
    }
    
    const finalResult = resultParts.join('').replace(/-d-/g, slide.toString());
    return finalResult;
  }

// Test case: 1 win iteration + 1 no-win iteration
const allDropResults = [
    {
        reelState: [
            ["symbol_n_1:1:0", "symbol_n_2:1:0", "symbol_n_3:1:0"],
            ["symbol_n_4:1:0", "symbol_n_5:1:0", "symbol_n_6:1:0"]
        ],
        multiplier: 1,
        dropJson: [
            {
                name: "symbol_n_1",
                win_total: 24,
                win_multi: 24,
                position: [1, 2, 3]
            }
        ]
    }
];

const finalReelOnScreen = [
    ["symbol_n_7:1:0", "symbol_n_8:1:0", "symbol_n_9:1:0"],
    ["symbol_n_10:1:0", "symbol_n_11:1:0", "symbol_n_12:1:0"]
];

const slide = 2;

const result = buildExtendedResult(allDropResults, finalReelOnScreen, slide);

console.log('=== RESULT ===');
console.log(result);

const iterations = result.split('#').filter(Boolean);
console.log(`\n✓ Iterations: ${iterations.length}`);
iterations.forEach((iter, idx) => {
    const fields = iter.split(';');
    console.log(`\n--- Iteration ${idx} ---`);
    console.log(`Raw iteration: ${iter}`);
    console.log(`dataIndex (field 0): ${fields[0]}`);
    console.log(`symbols (field 1, first 20 chars): ${fields[1]?.substring(0, 20)}`);
    console.log(`winResultNewVer (field 4): ${fields[4]}`);
    console.log(`winResultTotalNewVer (field 5): ${fields[5]}`);
    console.log(`multiplier (field 6): ${fields[6]}`);
    console.log(`winCount (field 7): ${fields[7]}`);
    console.log(`hasWin: ${fields[7] !== '0'}`);
});

console.log('\n=== VALIDATION ===');
console.log('✓ Should have 2 iterations:', iterations.length === 2 ? '✅ PASS' : '❌ FAIL');
console.log('✓ First iteration should have #:', result.includes('#') ? '✅ PASS' : '❌ FAIL');
console.log('✓ Last iteration should NOT have #:', !result.endsWith('#') ? '✅ PASS' : '❌ FAIL');
console.log('✓ First dataIndex should be 0/2:', iterations[0].startsWith('0/2;') ? '✅ PASS' : '❌ FAIL');
console.log('✓ Second dataIndex should be 1/2:', iterations[1].startsWith('1/2;') ? '✅ PASS' : '❌ FAIL');

const firstFields = iterations[0].split(';');
const secondFields = iterations[1].split(';');
console.log('✓ First multiplier should be 1:', firstFields[6] === '1' ? '✅ PASS' : `❌ FAIL (got ${firstFields[6]})`);
console.log('✓ Second multiplier should be 2:', secondFields[6] === '2' ? '✅ PASS' : `❌ FAIL (got ${secondFields[6]})`);
