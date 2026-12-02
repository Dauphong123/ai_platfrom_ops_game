# 0010. Rank Comes from Carry-Over State at Era Boundaries, Not from XP

Status: accepted

**Rank** (Junior, Mid-Level, Senior, Staff) is decided only at Era boundaries from **Carry-Over State** (trust, debt, risk), while XP drives a separate **Level** counter. We chose this over the existing XP-driven rank (`RANKS` in `js/state.js`) because XP can be farmed from Practice Drills, which would let a player buy seniority without shipping well; tying Rank to Carry-Over State makes the ladder reward *how* the engineer shipped. Rank is stored per **Timeline Branch**, and a **Jumped Career** gains at most one neutral step per skipped Era, never above Senior from jumping, so Staff and the top **Career Ending** stay earned.
