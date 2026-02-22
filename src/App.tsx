/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Trophy, 
  RotateCcw, 
  Timer, 
  Zap, 
  Play, 
  Pause, 
  Settings2,
  ChevronUp,
  AlertCircle
} from 'lucide-react';
import { GameMode, Block, GRID_ROWS, GRID_COLS, INITIAL_ROWS, TIME_LIMIT } from './types';

// Helper to generate a unique ID
const generateId = () => Math.random().toString(36).substring(2, 9);

// Helper to generate a random block value
const getRandomValue = () => Math.floor(Math.random() * 9) + 1;

export default function App() {
  const [grid, setGrid] = useState<(Block | null)[][]>([]);
  const [targetSum, setTargetSum] = useState<number>(0);
  const [score, setScore] = useState(0);
  const [highScore, setHighScore] = useState(() => {
    const saved = localStorage.getItem('sumstack-highscore');
    return saved ? parseInt(saved, 10) : 0;
  });
  const [mode, setMode] = useState<GameMode>(GameMode.CLASSIC);
  const [isGameStarted, setIsGameStarted] = useState(false);
  const [isGameOver, setIsGameOver] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [timeLeft, setTimeLeft] = useState(TIME_LIMIT);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [combo, setCombo] = useState(1);
  const [showSettings, setShowSettings] = useState(false);

  // Audio refs (placeholders for "juice")
  const tickSound = useRef<HTMLAudioElement | null>(null);

  const [isSuccess, setIsSuccess] = useState(false);

  // Generate a target sum that is guaranteed to be solvable from current grid
  const generateNewTarget = useCallback((currentGrid: (Block | null)[][]) => {
    const availableBlocks: Block[] = currentGrid.flat().filter((b): b is Block => b !== null);
    if (availableBlocks.length === 0) {
      setTargetSum(10); // Fallback
      return;
    }

    // Pick 2 to 4 random blocks to sum up
    const numToSum = Math.min(availableBlocks.length, Math.floor(Math.random() * 3) + 2);
    const shuffled = [...availableBlocks].sort(() => 0.5 - Math.random());
    const sum = shuffled.slice(0, numToSum).reduce((acc, b) => acc + b.value, 0);
    
    setTargetSum(sum);
  }, []);

  // Initialize game
  const initGame = useCallback((startImmediately = false) => {
    const newGrid: (Block | null)[][] = Array(GRID_ROWS).fill(null).map(() => Array(GRID_COLS).fill(null));
    
    // Fill initial rows from the bottom
    for (let r = GRID_ROWS - 1; r >= GRID_ROWS - INITIAL_ROWS; r--) {
      for (let c = 0; c < GRID_COLS; c++) {
        newGrid[r][c] = {
          id: generateId(),
          value: getRandomValue(),
          isSelected: false
        };
      }
    }
    
    setGrid(newGrid);
    setScore(0);
    setIsGameOver(false);
    setIsPaused(false);
    if (startImmediately) setIsGameStarted(true);
    setSelectedIds(new Set());
    setCombo(1);
    setTimeLeft(TIME_LIMIT);
    generateNewTarget(newGrid);
  }, [generateNewTarget]);

  useEffect(() => {
    initGame(false);
  }, [initGame]);

  // Save high score
  useEffect(() => {
    if (score > highScore) {
      setHighScore(score);
      localStorage.setItem('sumstack-highscore', score.toString());
    }
  }, [score, highScore]);

  // Add a new row at the bottom and shift everything up
  const addNewRow = useCallback(() => {
    setGrid(prev => {
      // Check if any block is in the top row (row 0)
      const isTopRowOccupied = prev[0].some(cell => cell !== null);
      if (isTopRowOccupied) {
        setIsGameOver(true);
        return prev;
      }

      const newGrid = prev.map((row, r) => {
        if (r === 0) return Array(GRID_COLS).fill(null);
        return [...prev[r]];
      });

      // Shift everything up
      for (let r = 0; r < GRID_ROWS - 1; r++) {
        newGrid[r] = [...newGrid[r + 1]];
      }

      // Add new row at the bottom
      newGrid[GRID_ROWS - 1] = Array(GRID_COLS).fill(null).map(() => ({
        id: generateId(),
        value: getRandomValue(),
        isSelected: false
      }));

      return newGrid;
    });
    
    if (mode === GameMode.TIME) {
      setTimeLeft(TIME_LIMIT);
    }
  }, [mode]);

  // Timer logic for Time Mode
  useEffect(() => {
    if (mode === GameMode.TIME && isGameStarted && !isGameOver && !isPaused) {
      const timer = setInterval(() => {
        setTimeLeft(prev => {
          if (prev <= 1) {
            addNewRow();
            setSelectedIds(new Set()); // Time out, clear selection
            setCombo(1); // Reset combo
            return TIME_LIMIT;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [mode, isGameStarted, isGameOver, isPaused, addNewRow]);

  const handleBlockClick = (id: string) => {
    if (isGameOver || isPaused) return;

    const newSelected = new Set(selectedIds);
    if (newSelected.has(id)) {
      newSelected.delete(id);
    } else {
      newSelected.add(id);
    }
    setSelectedIds(newSelected);

    // Calculate current sum
    const currentSum = Array.from(newSelected).reduce((acc, selId) => {
      const block = grid.flat().find(b => b?.id === selId);
      return acc + (block?.value || 0);
    }, 0);

    if (currentSum === targetSum) {
      // SUCCESS!
      setIsSuccess(true);
      setTimeout(() => setIsSuccess(false), 500);

      const points = targetSum * combo;
      setScore(prev => prev + points);
      setCombo(prev => Math.min(prev + 1, 5));
      
      // Clear blocks
      setGrid(prev => {
        const nextGrid = prev.map(row => 
          row.map(cell => (cell && newSelected.has(cell.id) ? null : cell))
        );
        return nextGrid;
      });

      if (mode === GameMode.CLASSIC) {
        setTimeout(addNewRow, 300);
      } else {
        // In time mode, reset timer on success
        setTimeLeft(TIME_LIMIT);
      }

      setSelectedIds(new Set());
      setTimeout(() => {
        setGrid(currentGrid => {
          generateNewTarget(currentGrid);
          return currentGrid;
        });
      }, 300);
    } else if (currentSum > targetSum) {
      // Over the target - reset selection and combo
      setSelectedIds(new Set());
      setCombo(1);
      // Trigger a small shake effect on the current sum display
      const currentSumEl = document.getElementById('current-sum-display');
      if (currentSumEl) {
        currentSumEl.classList.add('animate-shake');
        setTimeout(() => currentSumEl.classList.remove('animate-shake'), 500);
      }
    }
  };

  const currentSum = Array.from(selectedIds).reduce((acc, selId) => {
    const block = grid.flat().find(b => b?.id === selId);
    return acc + (block?.value || 0);
  }, 0);

  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-4 md:p-8 bg-zinc-950 text-zinc-100 overflow-hidden">
      {/* Background decoration */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden">
        <div className="absolute top-[-10%] left-[-10%] w-[40%] h-[40%] bg-emerald-500/10 blur-[120px] rounded-full" />
        <div className="absolute bottom-[-10%] right-[-10%] w-[40%] h-[40%] bg-blue-500/10 blur-[120px] rounded-full" />
      </div>

      {/* Header */}
      <div className="w-full max-w-md mb-6 flex flex-col gap-4 z-10">
        <div className="flex justify-between items-center">
          <div className="flex flex-col">
            <h1 className="text-2xl font-display font-bold tracking-tight text-emerald-400">数字求和消除</h1>
            <div className="flex items-center gap-2 text-xs text-zinc-500 font-mono">
              <Trophy size={12} className="text-yellow-500" />
              <span>最高分: {highScore}</span>
            </div>
          </div>
          <div className="flex gap-2">
            <button 
              onClick={() => setIsPaused(!isPaused)}
              className="p-2 rounded-lg glass hover:bg-white/10 transition-colors"
            >
              {isPaused ? <Play size={20} /> : <Pause size={20} />}
            </button>
            <button 
              onClick={() => initGame(true)}
              className="p-2 rounded-lg glass hover:bg-white/10 transition-colors"
            >
              <RotateCcw size={20} />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <motion.div 
            animate={isSuccess ? { scale: [1, 1.1, 1], backgroundColor: ['rgba(255,255,255,0.05)', 'rgba(52,211,153,0.2)', 'rgba(255,255,255,0.05)'] } : {}}
            className="glass rounded-2xl p-3 flex flex-col items-center justify-center relative overflow-hidden group"
          >
            <div className="absolute inset-0 bg-emerald-500/5 opacity-0 group-hover:opacity-100 transition-opacity" />
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">目标值</span>
            <span className="text-3xl font-display font-bold text-emerald-400 text-glow">{targetSum}</span>
          </motion.div>
          <div className="glass rounded-2xl p-3 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">当前和</span>
            <span id="current-sum-display" className={`text-3xl font-display font-bold transition-colors ${currentSum > targetSum ? 'text-red-400' : 'text-zinc-100'}`}>
              {currentSum}
            </span>
          </div>
          <div className="glass rounded-2xl p-3 flex flex-col items-center justify-center">
            <span className="text-[10px] font-bold text-zinc-500 uppercase tracking-widest mb-1">得分</span>
            <span className="text-3xl font-display font-bold text-blue-400">{score}</span>
          </div>
        </div>

        {mode === GameMode.TIME && (
          <div className="w-full h-2 bg-zinc-900 rounded-full overflow-hidden glass">
            <motion.div 
              className="h-full bg-emerald-500"
              initial={{ width: '100%' }}
              animate={{ width: `${(timeLeft / TIME_LIMIT) * 100}%` }}
              transition={{ duration: 1, ease: "linear" }}
            />
          </div>
        )}
      </div>

      {/* Game Grid */}
      <div className="relative z-10 w-full max-w-md aspect-[6/10] glass rounded-3xl p-2 shadow-2xl overflow-hidden">
        <div className="grid grid-cols-6 grid-rows-10 gap-1 h-full w-full">
          {grid.map((row, r) => 
            row.map((block, c) => (
              <div key={`${r}-${c}`} className="relative w-full h-full">
                <AnimatePresence mode="popLayout">
                  {block && (
                    <motion.button
                      key={block.id}
                      layoutId={block.id}
                      initial={{ scale: 0, opacity: 0 }}
                      animate={{ 
                        scale: 1, 
                        opacity: 1,
                        backgroundColor: selectedIds.has(block.id) ? 'rgba(52, 211, 153, 0.2)' : 'rgba(255, 255, 255, 0.05)',
                        borderColor: selectedIds.has(block.id) ? 'rgba(52, 211, 153, 0.5)' : 'rgba(255, 255, 255, 0.1)'
                      }}
                      exit={{ scale: 1.2, opacity: 0, filter: 'blur(10px)' }}
                      whileHover={{ scale: 1.05 }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => handleBlockClick(block.id)}
                      className={`w-full h-full rounded-xl border flex items-center justify-center text-xl font-display font-bold transition-all duration-200`}
                    >
                      {block.value}
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            ))
          )}
        </div>

        {/* Start Screen Overlay */}
        <AnimatePresence>
          {!isGameStarted && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 bg-zinc-950/95 backdrop-blur-md flex flex-col items-center justify-center p-8 text-center"
            >
              <motion.div
                initial={{ y: -20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.2 }}
              >
                <div className="w-20 h-20 bg-emerald-500/20 rounded-3xl flex items-center justify-center mb-6 mx-auto border border-emerald-500/30">
                  <Play size={40} className="text-emerald-400 ml-1" />
                </div>
                <h2 className="text-4xl font-display font-bold mb-2 text-zinc-100">数字求和消除</h2>
                <p className="text-zinc-400 mb-8 text-sm leading-relaxed">
                  点击数字使其相加等于目标值。<br/>
                  经典模式：成功后新增一行。<br/>
                  计时模式：时间耗尽强制新增一行。
                </p>
              </motion.div>

              <div className="flex flex-col gap-3 w-full max-w-xs">
                <button 
                  onClick={() => {
                    setMode(GameMode.CLASSIC);
                    initGame(true);
                  }}
                  className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-2xl transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
                >
                  <Zap size={20} />
                  开始经典模式
                </button>
                <button 
                  onClick={() => {
                    setMode(GameMode.TIME);
                    initGame(true);
                  }}
                  className="w-full py-4 bg-blue-500 hover:bg-blue-400 text-zinc-950 font-bold rounded-2xl transition-all shadow-lg shadow-blue-500/20 flex items-center justify-center gap-2"
                >
                  <Timer size={20} />
                  开始计时模式
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Pause Overlay */}
        <AnimatePresence>
          {isPaused && (
            <motion.div 
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-20 bg-zinc-950/80 backdrop-blur-sm flex flex-col items-center justify-center p-6 text-center"
            >
              <Pause size={48} className="text-zinc-500 mb-4" />
              <h2 className="text-2xl font-display font-bold mb-2">游戏暂停</h2>
              <button 
                onClick={() => setIsPaused(false)}
                className="px-8 py-3 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-2xl transition-all shadow-lg shadow-emerald-500/20"
              >
                继续游戏
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Game Over Overlay */}
        <AnimatePresence>
          {isGameOver && (
            <motion.div 
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              className="absolute inset-0 z-30 bg-zinc-950/90 backdrop-blur-md flex flex-col items-center justify-center p-6 text-center"
            >
              <AlertCircle size={64} className="text-red-500 mb-4" />
              <h2 className="text-4xl font-display font-bold mb-2 text-red-500">游戏结束</h2>
              <p className="text-zinc-400 mb-6">方块堆积到了顶部！</p>
              
              <div className="grid grid-cols-2 gap-4 w-full mb-8">
                <div className="glass p-4 rounded-2xl">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block mb-1">最终得分</span>
                  <span className="text-2xl font-display font-bold text-emerald-400">{score}</span>
                </div>
                <div className="glass p-4 rounded-2xl">
                  <span className="text-[10px] font-bold text-zinc-500 uppercase block mb-1">最高分</span>
                  <span className="text-2xl font-display font-bold text-blue-400">{highScore}</span>
                </div>
              </div>

              <button 
                onClick={() => initGame(true)}
                className="w-full py-4 bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold rounded-2xl transition-all shadow-lg shadow-emerald-500/20 flex items-center justify-center gap-2"
              >
                <RotateCcw size={20} />
                重新开始
              </button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <div className="w-full max-w-md mt-6 flex gap-3 z-10">
        <button 
          onClick={() => {
            setMode(GameMode.CLASSIC);
            initGame(true);
          }}
          className={`flex-1 py-3 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 ${mode === GameMode.CLASSIC ? 'bg-emerald-500 text-zinc-950 shadow-lg shadow-emerald-500/20' : 'glass text-zinc-400 hover:bg-white/10'}`}
        >
          <Zap size={18} />
          经典模式
        </button>
        <button 
          onClick={() => {
            setMode(GameMode.TIME);
            initGame(true);
          }}
          className={`flex-1 py-3 rounded-2xl font-bold transition-all flex items-center justify-center gap-2 ${mode === GameMode.TIME ? 'bg-blue-500 text-zinc-950 shadow-lg shadow-blue-500/20' : 'glass text-zinc-400 hover:bg-white/10'}`}
        >
          <Timer size={18} />
          计时模式
        </button>
      </div>

      {/* Combo indicator */}
      <AnimatePresence>
        {combo > 1 && (
          <motion.div 
            initial={{ opacity: 0, y: 20, scale: 0.5 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, scale: 1.5 }}
            className="fixed bottom-32 right-8 z-20 bg-yellow-500 text-zinc-950 px-4 py-2 rounded-full font-display font-bold flex items-center gap-2 shadow-xl shadow-yellow-500/20"
          >
            <Zap size={16} fill="currentColor" />
            连击 x{combo}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Instructions */}
      <div className="mt-8 text-center max-w-xs">
        <p className="text-xs text-zinc-500 leading-relaxed">
          选择数字使它们相加等于 <span className="text-emerald-400 font-bold">目标值</span>。
          不要让方块堆积到顶部！
        </p>
      </div>
    </div>
  );
}
