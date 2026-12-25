(() => {
  const HOME = "/Users/demo";
  const APP = `${HOME}/Library/Application Support/org.encroissant.app`;
  const DOCS = `${HOME}/Documents/EnCroissant`;
  const DB_DIR = `${APP}/db`;
  const ENGINES_DIR = `${APP}/engines`;
  const PUZZLES_DIR = `${APP}/puzzles`;

  const seed = (key, value) => {
    if (localStorage.getItem(key) === null) {
      localStorage.setItem(key, JSON.stringify(value));
    }
  };
  seed("document-dir", DOCS);
  seed("databases-dir", DB_DIR);
  seed("engines-dir", ENGINES_DIR);
  seed("puzzles-dir", PUZZLES_DIR);
  seed("sessions", [
    {
      player: "DemoPlayer",
      updatedAt: Date.now() - 7200_000,
      lichess: {
        username: "DemoPlayer",
        account: {
          id: "demoplayer",
          username: "DemoPlayer",
          perfs: {
            bullet: { rating: 1420, prog: 12, games: 400 },
            blitz: { rating: 1650, prog: -8, games: 1200 },
            rapid: { rating: 1780, prog: 20, games: 300 },
            classical: { rating: 1900, prog: 0, games: 50 },
          },
        },
      },
    },
  ]);
  seed("recent-files", [
    { name: "Kasparov - Topalov 1999", path: `${DOCS}/Kasparov - Topalov 1999.pgn`, type: "game", lastOpened: Date.now() - 3600_000 },
    { name: "Sicilian Najdorf", path: `${DOCS}/Repertoires/Sicilian Najdorf.pgn`, type: "repertoire", lastOpened: Date.now() - 86400_000 },
    { name: "World Championship 2024", path: `${DOCS}/Tournaments/World Championship 2024.pgn`, type: "tournament", lastOpened: Date.now() - 86400_000 * 4 },
    { name: "Tactics Vol. 3", path: `${DOCS}/Puzzles/Tactics Vol. 3.pgn`, type: "puzzle", lastOpened: Date.now() - 86400_000 * 9 },
  ]);
  seed("piece-set", "staunty");
  seed("board-image", "gray.svg");
  seed("show-arrows", true);
  seed("show-consecutive-arrows", false);
  seed("show-variation-arrows", false);
  seed("default-panel-tab", "analysis");
  seed("show-coordinates-v2", "edge");
  seed("table-view", false);
  seed("move-highlight", true);
  seed("move-dests", true);
  seed("native-bar", false);
  if (localStorage.getItem("tabs") === null) {
    sessionStorage.setItem(
      "tabs",
      JSON.stringify([
        { name: "Tab.NewTab", value: "tab-home", type: "new", gameOrigin: { kind: "none" } },
      ]),
    );
    sessionStorage.setItem("activeTab", JSON.stringify("tab-home"));
  }

  const samplePgn = `[Event "World Championship"]
[Site "Reykjavik ISL"]
[Date "1972.07.23"]
[Round "6"]
[White "Fischer, Robert James"]
[Black "Spassky, Boris V"]
[Result "1-0"]
[WhiteElo "2785"]
[BlackElo "2660"]
[TimeControl "40/150:20"]
[Opening "Queen's Gambit Declined"]

1. c4 e6 2. Nf3 d5 3. d4 Nf6 4. Nc3 Be7 5. Bg5 O-O 6. e3 h6
7. Bh4 b6 8. cxd5 Nxd5 9. Bxe7 Qxe7 10. Nxd5 exd5 11. Rc1 Be6
12. Qa4 c5 13. Qa3 Rc8 14. Bb5 a6 15. dxc5 bxc5 16. O-O Ra7
17. Be2 Nd7 18. Nd4 Qf8 19. Nxe6 fxe6 20. e4 d4 21. f4 Qe7
22. e5 Rb8 23. Bc4 Kh8 24. Qh3 Nf8 25. b3 a5 26. f5 exf5
27. Rxf5 Nh7 28. Rcf1 Qd8 29. Qg3 Re7 30. h4 Rbb7 31. e6 Rbc7
32. Qe5 Qe8 33. a4 Qd8 34. R1f2 Qe8 35. R2f3 Qd8 36. Bd3 Qe8
37. Qe4 Nf6 38. Rxf6 gxf6 39. Rxf6 Kg8 40. Bc4 Kh8 41. Qf4 1-0`;

  const lexPgn = (pgn) => {
    const tokens = [];
    const lines = String(pgn).split(/\r?\n/);
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed) continue;
      const header = trimmed.match(/^\[([^\s]+)\s+"(.*)"\]$/);
      if (header) {
        tokens.push({ type: "Header", value: { tag: header[1], value: header[2] } });
        continue;
      }
      const comment = trimmed.match(/^\{(.*)\}$/);
      if (comment) {
        tokens.push({ type: "Comment", value: comment[1] });
        continue;
      }
      for (const raw of trimmed.split(/\s+/)) {
        if (!raw || /^\d+\.(\.\.)?$/.test(raw)) continue;
        if (raw === "1-0" || raw === "0-1" || raw === "1/2-1/2" || raw === "*") {
          tokens.push({ type: "Outcome", value: raw });
        } else if (/^\$\d+$/.test(raw)) {
          tokens.push({ type: "Nag", value: raw });
        } else if (raw === "(") {
          tokens.push({ type: "ParenOpen" });
        } else if (raw === ")") {
          tokens.push({ type: "ParenClose" });
        } else {
          tokens.push({ type: "San", value: raw.replace(/[!?]+$/, "") });
        }
      }
    }
    return tokens;
  };

  const enginesJson = JSON.stringify([
    {
      type: "local",
      id: "sf",
      name: "Stockfish",
      version: "19",
      path: `${ENGINES_DIR}/stockfish/stockfish-macos-universal`,
      elo: 3635,
      loaded: true,
      go: { t: "Depth", c: 18 },
      settings: [
        { name: "Threads", value: 2 },
        { name: "Hash", value: 256 },
        { name: "MultiPV", value: 3 },
      ],
    },
    {
      type: "local",
      id: "maia-600",
      name: "Maia – Beginner (600)",
      version: "0.1.0",
      path: `${ENGINES_DIR}/maia3/Maia3`,
      elo: 600,
      loaded: true,
      go: { t: "Depth", c: 1 },
      settings: [
        { name: "MultiPV", value: 5 },
        { name: "Elo", value: 600 },
      ],
    },
    {
      type: "local",
      id: "maia-800",
      name: "Maia – Novice (800)",
      version: "0.1.0",
      path: `${ENGINES_DIR}/maia3/Maia3-800`,
      elo: 800,
      loaded: true,
      go: { t: "Depth", c: 1 },
      settings: [{ name: "MultiPV", value: 5 }],
    },
    {
      type: "lichess",
      id: "lichess-cloud",
      name: "Lichess Cloud",
      loaded: true,
      go: { t: "Infinite" },
      settings: [],
    },
  ]);

  const databases = [
    {
      file: `${DB_DIR}/Lumbra's Gigabase.duckdb`,
      filename: "Lumbra's Gigabase.duckdb",
      needs_conversion: false,
      title: "Lumbra's Gigabase",
      description: "A large collection of master games.",
      player_count: 129430,
      event_count: 18240,
      game_count: 5312442,
      storage_size: 8543210000,
    },
    {
      file: `${DB_DIR}/Club Games.duckdb`,
      filename: "Club Games.duckdb",
      needs_conversion: false,
      title: "Club Games",
      description: "Local club tournament archive.",
      player_count: 642,
      event_count: 38,
      game_count: 14820,
      storage_size: 18342000,
    },
  ];

  const sampleGames = [
    {
      id: 1, fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      event: "World Championship", site: "Reykjavik ISL", date: "1972.07.23", round: "6",
      white: "Fischer, Robert James", white_elo: 2785, black: "Spassky, Boris V", black_elo: 2660,
      result: "1-0", ply_count: 81, moves: "c4 e6 Nf3 d5 d4 Nf6 Nc3 Be7 Bg5 O-O",
      time_control: "40/150:20",
    },
    {
      id: 2, fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      event: "World Championship", site: "Reykjavik ISL", date: "1972.08.10", round: "11",
      white: "Spassky, Boris V", white_elo: 2660, black: "Fischer, Robert James", black_elo: 2785,
      result: "0-1", ply_count: 61, moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
      time_control: "40/150:20",
    },
    {
      id: 3, fen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
      event: "Candidates", site: "Bled SLO", date: "1959.10.02", round: "4",
      white: "Tal, Mikhail", white_elo: 2700, black: "Fischer, Robert James", black_elo: 2750,
      result: "1-0", ply_count: 65, moves: "e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6",
      time_control: "40/150:20",
    },
  ];

  const players = [
    { name: "Fischer, Robert James", elo: 2785 },
    { name: "Spassky, Boris V", elo: 2660 },
    { name: "Tal, Mikhail", elo: 2700 },
    { name: "Carlsen, Magnus", elo: 2830 },
  ];

  const events = [
    { name: "World Championship", games_count: 48 },
    { name: "Candidates", games_count: 32 },
    { name: "Club Championship", games_count: 18 },
  ];

  const bestMoves = [
    {
      nodes: 1850000, depth: 22, multipv: 1,
      score: { value: { type: "cp", value: 34 }, wdl: [300, 520, 180] },
      uciMoves: ["e2e4", "e7e5", "g1f3", "b8c6", "f1b5"],
      sanMoves: ["e4", "e5", "Nf3", "Nc6", "Bb5"],
      nps: 1200000,
    },
    {
      nodes: 1850000, depth: 22, multipv: 2,
      score: { value: { type: "cp", value: 18 }, wdl: [280, 530, 190] },
      uciMoves: ["d2d4", "g8f6", "c2c4", "e7e6", "b1c3"],
      sanMoves: ["d4", "Nf6", "c4", "e6", "Nc3"],
      nps: 1200000,
    },
    {
      nodes: 1850000, depth: 22, multipv: 3,
      score: { value: { type: "cp", value: 5 }, wdl: [250, 540, 210] },
      uciMoves: ["c2c4", "e7e5", "b1c3", "g8f6", "g2g3"],
      sanMoves: ["c4", "e5", "Nc3", "Nf6", "g3"],
      nps: 1200000,
    },
  ];

  const listeners = new Map();
  function emitMockEvent(event, payload) {
    let sent = false;
    for (const [name, l] of listeners) {
      if (name === event && callbacks.has(l.handler)) {
        callbacks.get(l.handler).cb({ event, id: l.id, payload });
        sent = true;
      }
    }
    return sent;
  }
  window.__mockEmit = emitMockEvent;
  window.__mockPushMoves = (ucis) => {
    const g = window.__mockGame;
    if (!g) return false;
    for (const uci of ucis) {
      g.moves.push({ uci, san: uci, fenAfter: g.currentFen, clock: null, whiteTime: null, blackTime: null });
    }
    g.ply = g.moves.length;
    g.turn = g.ply % 2 === 0 ? "white" : "black";
    emitMockEvent("game-move-event", { gameId: g.gameId, moves: structuredClone(g.moves), fen: g.currentFen, whiteTime: null, blackTime: null });
    return true;
  };
  window.__analyzeCalls = [];
  window.__lastGameId = null;
  let nextId = 1;
  const callbacks = new Map();

  const dirEntries = (path) => {
    if (path === DB_DIR) {
      return databases.map((d) => ({
        name: d.filename, isDirectory: false, isFile: true, isSymlink: false,
      }));
    }
    if (path === DOCS) {
      return [
        { name: "Kasparov - Topalov 1999.pgn", isDirectory: false, isFile: true, isSymlink: false },
        { name: "Fischer - Spassky 1992.pgn", isDirectory: false, isFile: true, isSymlink: false },
        { name: "Repertoires", isDirectory: true, isFile: false, isSymlink: false },
        { name: "Tournaments", isDirectory: true, isFile: false, isSymlink: false },
        { name: "Puzzles", isDirectory: true, isFile: false, isSymlink: false },
        { name: "notes.txt", isDirectory: false, isFile: true, isSymlink: false },
      ];
    }
    if (path === `${DOCS}/Repertoires`) {
      return [
        { name: "Sicilian Najdorf.pgn", isDirectory: false, isFile: true, isSymlink: false },
        { name: "French Defence.pgn", isDirectory: false, isFile: true, isSymlink: false },
      ];
    }
    if (path === `${DOCS}/Tournaments`) {
      return [
        { name: "World Championship 2024.pgn", isDirectory: false, isFile: true, isSymlink: false },
      ];
    }
    if (path === `${DOCS}/Puzzles`) {
      return [
        { name: "Tactics Vol. 3.pgn", isDirectory: false, isFile: true, isSymlink: false },
      ];
    }
    if (path === PUZZLES_DIR) {
      return [
        { name: "Lichess Puzzles 2026.duckdb", isDirectory: false, isFile: true, isSymlink: false },
      ];
    }
    if (path === ENGINES_DIR) {
      return [{ name: "engines.json", isDirectory: false, isFile: true, isSymlink: false }];
    }
    return [];
  };

  const handlePlugin = async (cmd, args) => {
    if (cmd === "plugin:event|listen") {
      const id = nextId++;
      listeners.set(args.event, { handler: args.handler, id });
      return id;
    }
    if (cmd === "plugin:event|unlisten") return null;
    if (cmd === "plugin:event|emit") return null;
    if (cmd === "plugin:path|resolve_directory") {
      const map = { 6: `${HOME}/Documents`, 12: "/tmp", 14: APP, 17: `${APP}/logs`, 21: HOME };
      return map[args.directory] || `${HOME}/Documents`;
    }
    if (cmd === "plugin:path|resolve") return args.paths.join("/").replace(/\/+/g, "/");
    if (cmd === "plugin:path|join") return args.paths.join("/").replace(/\/+/g, "/");
    if (cmd === "plugin:path|dirname") return args.path.split("/").slice(0, -1).join("/");
    if (cmd === "plugin:path|basename") {
      let base = args.path.split("/").pop() || "";
      if (args.ext && base.endsWith(`.${args.ext}`)) base = base.slice(0, -(args.ext.length + 1));
      return base;
    }
    if (cmd === "plugin:path|extname") {
      const base = args.path.split("/").pop() || "";
      const idx = base.lastIndexOf(".");
      return idx > 0 ? base.slice(idx) : "";
    }
    if (cmd === "plugin:path|normalize") return args.path;
    if (cmd === "plugin:fs|exists") return true;
    if (cmd === "plugin:fs|mkdir") return null;
    if (cmd === "plugin:fs|remove") return null;
    if (cmd === "plugin:fs|rename") return null;
    if (cmd === "plugin:fs|write_file" || cmd === "plugin:fs|write_text_file") return null;
    if (cmd === "plugin:fs|read_dir") return dirEntries(args.path);
    if (cmd === "plugin:fs|read_text_file") {
      let text = "";
      if (args.path.endsWith("engines.json")) text = enginesJson;
      else if (args.path.endsWith(".pgn")) text = samplePgn;
      else if (args.path.endsWith(".info")) {
        const type = /Sicilian|French/i.test(args.path)
          ? "repertoire"
          : /World Championship/i.test(args.path)
            ? "tournament"
            : /Tactics/i.test(args.path)
              ? "puzzle"
              : "game";
        text = JSON.stringify({ type, tags: [] });
      }
      return Array.from(new TextEncoder().encode(text));
    }
    if (cmd === "plugin:fs|read_file") return new Uint8Array();
    if (cmd === "plugin:fs|stat" || cmd === "plugin:fs|lstat") {
      return { isFile: true, isDirectory: false, isSymlink: false, size: 1280, mtime: Date.now(), atime: Date.now(), birthtime: Date.now(), readonly: false, fileAttributes: null, dev: 0, ino: 0, mode: 0, nlink: 1, uid: 0, gid: 0, rdev: 0, blksize: 4096, blocks: 2 };
    }
    if (cmd === "plugin:os|locale") return "en-US";
    if (cmd === "plugin:os|hostname") return "demo-mac";
    if (cmd === "plugin:log|log") return null;
    if (cmd === "plugin:cli|cli_matches") {
      return { args: { file: { occurrences: 0, value: null } }, subcommand: null };
    }
    if (cmd === "plugin:deep-link|get_current") return [];
    if (cmd === "plugin:updater|check") return null;
    if (cmd.startsWith("plugin:window|")) {
      if (cmd.endsWith("is_maximized") || cmd.endsWith("is_minimized") || cmd.endsWith("is_focused") || cmd.endsWith("is_fullscreen")) return false;
      if (cmd.endsWith("get_all_windows")) return ["main"];
      if (cmd.endsWith("scale_factor")) return 2;
      if (cmd.endsWith("inner_size") || cmd.endsWith("outer_size")) return { width: 1440, height: 900 };
      if (cmd.endsWith("inner_position") || cmd.endsWith("outer_position")) return { x: 0, y: 0 };
      if (cmd.endsWith("theme")) return "dark";
      return null;
    }
    if (cmd.startsWith("plugin:app|")) {
      if (cmd.endsWith("version")) return "0.16.2";
      if (cmd.endsWith("name")) return "En Croissant";
      return null;
    }
    if (cmd === "plugin:dialog|open") return null;
    if (cmd === "plugin:dialog|save") return null;
    if (cmd === "plugin:dialog|message") return true;
    if (cmd === "plugin:dialog|ask") return false;
    if (cmd === "plugin:process|restart" || cmd === "plugin:process|exit") return null;
    if (cmd === "plugin:opener|open_url" || cmd === "plugin:opener|open_path") return null;
    if (cmd === "plugin:http|fetch") throw new Error("network disabled in mock");
    return undefined;
  };

  const invoke = async (cmd, args = {}) => {
    if (cmd.startsWith("plugin:")) {
      const res = await handlePlugin(cmd, args);
      if (res !== undefined) return res;
      (window.__unhandled = window.__unhandled || []).push("plugin:" + cmd);
      return null;
    }
    switch (cmd) {
      case "close_splashscreen": return null;
      case "get_engine_config": return {
        name: "Stockfish 19",
        options: [
          { type: "spin", value: { name: "Threads", default: 1, min: 1, max: 1024 } },
          { type: "spin", value: { name: "Hash", default: 16, min: 1, max: 33554432 } },
          { type: "spin", value: { name: "MultiPV", default: 1, min: 1, max: 500 } },
          { type: "check", value: { name: "UCI_ShowWDL", default: false } },
          { type: "spin", value: { name: "Contempt", default: 0, min: -100, max: 100 } },
        ],
      };
      case "is_bmi2_compatible": return true;
      case "memory_size": return 16384;
      case "get_sound_server_port": return 0;
      case "get_progress": return null;
      case "clear_progress": return null;
      case "file_exists": return true;
      case "get_file_metadata": return { last_modified: Date.now() / 1000 };
      case "count_pgn_games": return 12;
      case "read_games": return [samplePgn, samplePgn];
      case "lex_pgn": return lexPgn(args.pgn);
      case "get_opening_from_fen":
      case "get_opening_from_fens":
      case "get_opening_from_name": return "Queen's Gambit Declined";
      case "search_opening_name": return [{ name: "Queen's Gambit Declined", fen: "rnbqkbnr/ppp2ppp/4p3/3p4/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 2 3" }];
      case "get_players_game_info": return { site_stats_data: [] };
      case "get_db_info": {
        const found = databases.find((d) => d.file === args.file);
        if (found) return found;
        throw "Database not found";
      }
      case "get_games": return { data: sampleGames, count: 3 };
      case "get_players": return { data: players, count: players.length };
      case "get_tournaments": return { data: events, count: events.length };
      case "get_player": return { name: "Fischer, Robert James", elo: 2785 };
      case "search_position": return [[
        { move: "e4", total: 4200, white: 1850, draw: 1050, black: 1300 },
        { move: "d4", total: 3100, white: 1400, draw: 900, black: 800 },
        { move: "Nf3", total: 1400, white: 600, draw: 400, black: 400 },
        { move: "c4", total: 950, white: 420, draw: 260, black: 270 }
      ], sampleGames];
      case "get_puzzle_db_info": return { title: "Lichess Puzzles 2026", description: "Lichess puzzle database", puzzleCount: 5000000, storageSize: 250000000, path: `${PUZZLES_DIR}/Lichess Puzzles 2026.duckdb` };
      case "get_puzzle_themes": return ["fork", "pin", "mateIn2", "sacrifice"];
      case "get_themes_for_puzzle": return ["fork", "pin"];
      case "get_puzzle": return { id: 12345, fen: "r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4", moves: "d2d4 e5d4 c2c3", rating: 1450, rating_deviation: 80, popularity: 92, nb_plays: 12345 };
      case "get_best_moves": return [65, bestMoves];
      case "analyze_game": {
        window.__analyzeCalls.push({ goMode: args.goMode, movesLen: args.options?.moves?.length, startPly: args.options?.startPly });
        const channel = args.onPosition;
        const id = typeof channel === "object" && channel ? channel.id : undefined;
        const mvs = args.options?.moves || [];
        const startPly = args.options?.startPly ?? 0;
        const len = mvs.length + 1;
        const entries = Array.from({ length: len }, (_, k) => {
          const cp = k === 0 ? 40 : 10;
          return { best: bestMoves.slice(0, 2).map((b, i) => ({ ...b, score: { value: { type: "cp", value: cp - i * 20 }, wdl: [350, 400, 250] } })), novelty: false, is_sacrifice: false };
        });
        if (id !== undefined && callbacks.has(id)) {
          entries.forEach((ma, k) => callbacks.get(id).cb({ index: k, message: [startPly + k, ma] }));
        }
        return entries;
      }
      case "get_game_state": {
        if (!window.__mockGame || window.__mockGame.gameId !== args.gameId) {
          return structuredClone({
            gameId: args.gameId, status: "playing",
            initialFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            moves: [], currentFen: "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1",
            ply: 0, turn: "white", whiteTime: null, blackTime: null,
            whitePlayer: "Player", blackPlayer: "Stockfish"
          });
        }
        return structuredClone(window.__mockGame);
      }
      case "start_game": {
        const cfg = args.config || {};
        const initFen = cfg.initialFen || "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";
        window.__lastGameId = args.gameId;
        window.__mockGame = {
          gameId: args.gameId,
          status: "playing",
          initialFen: initFen,
          moves: [],
          currentFen: initFen,
          ply: 0,
          turn: "white",
          whiteTime: null,
          blackTime: null,
          whitePlayer: (cfg.white && cfg.white.name) || "Player",
          blackPlayer: (cfg.black && cfg.black.name) || "Stockfish"
        };
        return structuredClone(window.__mockGame);
      }
      case "make_game_move": {
        const g = window.__mockGame;
        if (g) {
          g.moves.push({ uci: args.uci, san: args.uci, fenAfter: g.currentFen, clock: null, whiteTime: null, blackTime: null });
          g.ply = g.moves.length;
          g.turn = g.ply % 2 === 0 ? "white" : "black";
          const gid = g.gameId;
          setTimeout(() => emitMockEvent("game-move-event", { gameId: gid, moves: structuredClone(g.moves), fen: g.currentFen, whiteTime: null, blackTime: null }), 15);
        }
        return structuredClone(g);
      }
      case "take_back_game_move": {
        const g = window.__mockGame;
        if (g && g.moves.length) { g.moves.pop(); g.ply = g.moves.length; }
        return g ? structuredClone(g) : null;
      }
      case "resign_game": {
        const g = window.__mockGame || { gameId: args.gameId, moves: [] };
        const result = { type: args.color === "white" ? "blackWins" : "whiteWins", reason: "resignation" };
        g.status = { finished: { result } };
        g.result = result;
        window.__mockGame = g;
        const gid = g.gameId;
        const movesCopy = structuredClone(g.moves || []);
        setTimeout(() => emitMockEvent("game-over-event", { gameId: gid, result, moves: movesCopy }), 20);
        return structuredClone(g);
      }
      case "abort_game": return null;
      case "kill_engines":
      case "kill_engine":
      case "stop_engine":
      case "cancel_analysis": return null;
      case "get_engine_logs":
      case "get_game_engine_logs": return [{ type: "gui", value: "Engine ready" }];
      case "delete_database": return null;
      case "compact_database": return null;
      case "delete_empty_games": return 0;
      case "delete_duplicated_games": return 0;
      case "delete_game":
      case "delete_db_game":
      case "write_db_game":
      case "edit_db_info":
      case "export_to_pgn":
      case "export_collection":
      case "copy_collection":
      case "delete_collection":
      case "collection_ids":
      case "write_game":
      case "convert_pgn":
      case "convert_legacy_database":
      case "download_file":
      case "authenticate":
      case "set_file_as_executable":
      case "recognize_chess_image": return null;
      default:
        (window.__unhandled = window.__unhandled || []).push(cmd);
        return null;
    }
  };

  window.__TAURI_OS_PLUGIN_INTERNALS__ = {
    eol: "\n", platform: "macos", version: "15.0", family: "unix",
    type: "macos", arch: "aarch64", exe_extension: "", locale: "en-US",
  };
  window.__TAURI_EVENT_PLUGIN_INTERNALS__ = { unregisterListener: () => {} };
  window.__TAURI_INTERNALS__ = {
    metadata: {
      currentWindow: { label: "main" },
      currentWebview: { label: "main", windowLabel: "main" },
    },
    transformCallback(cb, once) {
      const id = nextId++;
      callbacks.set(id, { cb, once });
      return id;
    },
    unregisterCallback(id) { callbacks.delete(id); },
    convertFileSrc(path) { return path; },
    invoke,
  };
})();
