import asyncio
import json
import os
import re
import ssl
import time
import unicodedata
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import decky

API_BASE = "https://retroachievements.org/API/"
VERSION = getattr(decky, "DECKY_PLUGIN_VERSION", "1.0.1")
SETTINGS_PATH = os.path.join(decky.DECKY_PLUGIN_SETTINGS_DIR, "cheevoviewer.json")
GAMELIST_DIR = os.path.join(decky.DECKY_PLUGIN_RUNTIME_DIR, "gamelists")
GAMELIST_TTL = 3 * 24 * 3600

# RetroAchievements comment "kinds" for API_GetComments.php. Game (1) and achievement (2) are used here.
COMMENT_KINDS = {"game": 1, "achievement": 2}

_state: Dict[str, str] = {"username": "", "api_key": ""}
_cache: Dict[str, Any] = {}


class RAError(Exception):
    def __init__(self, message: str, status: int = 0):
        super().__init__(message)
        self.message = message
        self.status = status


def _err(e: Exception) -> Dict[str, Any]:
    if isinstance(e, RAError):
        return {"ok": False, "error": e.message, "status": e.status}
    decky.logger.error(f"Unexpected error: {e!r}")
    return {"ok": False, "error": f"Something went wrong: {e}"}


def pick(d: Any, *keys: str, default: Any = None) -> Any:
    """Return the first non-null value for any of the given keys (the API has used both
    PascalCase and camelCase keys across versions)."""
    if not isinstance(d, dict):
        return default
    for k in keys:
        if k in d and d[k] is not None:
            return d[k]
    return default


def to_int(v: Any, default: int = 0) -> int:
    try:
        return int(v)
    except (TypeError, ValueError):
        try:
            return int(float(v))
        except (TypeError, ValueError):
            return default


def _ssl_context() -> ssl.SSLContext:
    candidates = [
        os.environ.get("SSL_CERT_FILE"),
        "/etc/ssl/certs/ca-certificates.crt",
        "/etc/ssl/cert.pem",
        "/etc/pki/tls/certs/ca-bundle.crt",
    ]
    for path in candidates:
        if path and os.path.isfile(path):
            try:
                return ssl.create_default_context(cafile=path)
            except Exception:
                continue
    return ssl.create_default_context()


_SSL = _ssl_context()


def _http_get(endpoint: str, params: Dict[str, Any], timeout: int = 25) -> Any:
    query = urllib.parse.urlencode({k: v for k, v in params.items() if v is not None})
    url = f"{API_BASE}{endpoint}?{query}"
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": f"CheevoViewer/{VERSION} (Decky Loader plugin)",
            "Accept": "application/json",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout, context=_SSL) as resp:
            body = resp.read()
    except urllib.error.HTTPError as e:
        if e.code in (401, 403):
            raise RAError("RetroAchievements rejected the username or API key.", e.code)
        if e.code == 404:
            raise RAError("RetroAchievements couldn't find that.", e.code)
        if e.code == 429:
            raise RAError("RetroAchievements is rate limiting requests. Try again shortly.", e.code)
        if e.code in (400, 422):
            raise RAError("RetroAchievements rejected that request.", e.code)
        raise RAError(f"RetroAchievements returned an error ({e.code}).", e.code)
    except urllib.error.URLError as e:
        raise RAError(f"Couldn't reach RetroAchievements ({e.reason}).")
    except (TimeoutError, OSError) as e:
        raise RAError(f"Couldn't reach RetroAchievements ({e}).")

    try:
        text = body.decode("utf-8")
        data = json.loads(text) if text.strip() else {}
    except (UnicodeDecodeError, ValueError):
        raise RAError("RetroAchievements sent back something unreadable.")

    if isinstance(data, dict) and "message" in data and len(data) <= 3:
        msg = str(data.get("message") or "")
        if "unauth" in msg.lower() or "invalid" in msg.lower():
            raise RAError("RetroAchievements rejected the username or API key.", 401)
        raise RAError(msg or "RetroAchievements returned an error.")
    return data


async def _ra(endpoint: str, params: Optional[Dict[str, Any]] = None, ttl: int = 60) -> Any:
    if not _state["api_key"]:
        raise RAError("Log in with your RetroAchievements username and API key first.", 401)
    params = dict(params or {})
    key = endpoint + "?" + urllib.parse.urlencode(sorted((k, str(v)) for k, v in params.items()))
    now = time.time()
    hit = _cache.get(key)
    if hit and ttl > 0 and now - hit[0] < ttl:
        return hit[1]
    full = dict(params)
    full["y"] = _state["api_key"]
    loop = asyncio.get_running_loop()
    data = await loop.run_in_executor(None, _http_get, endpoint, full)
    _cache[key] = (now, data)
    if len(_cache) > 250:
        for old in sorted(_cache, key=lambda k: _cache[k][0])[:50]:
            _cache.pop(old, None)
    return data


def _load_settings() -> None:
    try:
        with open(SETTINGS_PATH, "r", encoding="utf-8") as f:
            data = json.load(f)
        _state["username"] = str(data.get("username", "")).strip()
        _state["api_key"] = str(data.get("api_key", "")).strip()
    except FileNotFoundError:
        pass
    except Exception as e:
        decky.logger.error(f"Couldn't read settings: {e!r}")


def _save_settings() -> None:
    os.makedirs(os.path.dirname(SETTINGS_PATH), exist_ok=True)
    tmp = SETTINGS_PATH + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"username": _state["username"], "api_key": _state["api_key"]}, f)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, SETTINGS_PATH)


def _parse_date(s: Any) -> Optional[float]:
    if not s or not isinstance(s, str):
        return None
    v = s.strip()
    try:
        if re.match(r"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$", v):
            return datetime.strptime(v, "%Y-%m-%d %H:%M:%S").replace(tzinfo=timezone.utc).timestamp()
        return datetime.fromisoformat(v.replace("Z", "+00:00")).timestamp()
    except ValueError:
        return None


def _norm_type(t: Any) -> Optional[str]:
    if not t:
        return None
    v = str(t).strip().lower().replace("-", "_").replace(" ", "_")
    return v if v in ("missable", "progression", "win_condition") else None


def _brief_game(g: Any) -> Dict[str, Any]:
    return {
        "id": to_int(pick(g, "ID", "id", "GameID", "gameId")),
        "title": str(pick(g, "Title", "title", default="Unknown game")),
        "console": str(pick(g, "ConsoleName", "consoleName", default="")),
        "icon": str(pick(g, "ImageIcon", "imageIcon", default="")),
        "achievements": to_int(pick(g, "NumAchievements", "numAchievements", "AchievementsTotal", "achievementsTotal")),
        "points": to_int(pick(g, "Points", "points")),
    }


def _norm_search(s: str) -> str:
    s = unicodedata.normalize("NFKD", s or "")
    s = "".join(ch for ch in s if not unicodedata.combining(ch))
    return re.sub(r"[^\w]+", " ", s.lower()).strip()


def _iter_achievements(container: Any):
    if isinstance(container, dict):
        for k, v in container.items():
            yield str(k), v
    elif isinstance(container, list):
        for v in container:
            yield str(pick(v, "ID", "id", default="")), v


async def _game_list(console_id: int) -> List[Dict[str, Any]]:
    os.makedirs(GAMELIST_DIR, exist_ok=True)
    path = os.path.join(GAMELIST_DIR, f"{console_id}.json")
    try:
        if time.time() - os.path.getmtime(path) < GAMELIST_TTL:
            with open(path, "r", encoding="utf-8") as f:
                return json.load(f)
    except (OSError, ValueError):
        pass
    if not _state["api_key"]:
        raise RAError("Log in with your RetroAchievements username and API key first.", 401)
    loop = asyncio.get_running_loop()
    data = await loop.run_in_executor(
        None, lambda: _http_get("API_GetGameList.php", {"y": _state["api_key"], "i": console_id, "f": 1}, 90)
    )
    games = data if isinstance(data, list) else []
    slim = [_brief_game(g) for g in games]
    try:
        with open(path, "w", encoding="utf-8") as f:
            json.dump(slim, f)
    except OSError as e:
        decky.logger.warning(f"Couldn't cache game list: {e!r}")
    return slim


class Plugin:
    async def get_settings(self) -> Dict[str, Any]:
        return {"username": _state["username"], "hasKey": bool(_state["api_key"])}

    async def login(self, username: str, api_key: str) -> Dict[str, Any]:
        username = (username or "").strip()
        api_key = (api_key or "").strip()
        if not username or not api_key:
            return {"ok": False, "error": "Enter both a username and an API key."}
        previous = dict(_state)
        _state["username"] = username
        _state["api_key"] = api_key
        _cache.clear()
        try:
            profile = await _ra("API_GetUserProfile.php", {"u": username}, ttl=0)
            user = pick(profile, "User", "user")
            if not user:
                raise RAError("RetroAchievements couldn't find that user.", 404)
            _state["username"] = str(user)
            _save_settings()
            return {"ok": True, "username": str(user)}
        except Exception as e:
            _state.update(previous)
            _cache.clear()
            return _err(e)

    async def logout(self) -> Dict[str, Any]:
        _state["username"] = ""
        _state["api_key"] = ""
        _cache.clear()
        try:
            os.remove(SETTINGS_PATH)
        except FileNotFoundError:
            pass
        except OSError as e:
            decky.logger.error(f"Couldn't remove settings: {e!r}")
        return {"ok": True}

    async def clear_cache(self) -> Dict[str, Any]:
        _cache.clear()
        return {"ok": True}

    async def get_summary(self, force: bool = False) -> Dict[str, Any]:
        try:
            d = await _ra(
                "API_GetUserSummary.php",
                {"u": _state["username"], "g": 10, "a": 0},
                ttl=0 if force else 15,
            )
            status = str(pick(d, "Status", "status", default="")).lower()
            presence_date = pick(d, "RichPresenceMsgDate", "richPresenceMsgDate")
            ts = _parse_date(presence_date)
            playing = status == "online" or (ts is not None and time.time() - ts < 600)

            recent = [_brief_game(g) for g in (pick(d, "RecentlyPlayed", "recentlyPlayed", default=[]) or [])]
            for r, raw in zip(recent, pick(d, "RecentlyPlayed", "recentlyPlayed", default=[]) or []):
                r["lastPlayed"] = str(pick(raw, "LastPlayed", "lastPlayed", default=""))

            last_raw = pick(d, "LastGame", "lastGame")
            last_id = to_int(pick(d, "LastGameID", "lastGameId"))
            last = _brief_game(last_raw) if isinstance(last_raw, dict) else None
            if last is None and last_id:
                last = next((r for r in recent if r["id"] == last_id), None)
            if last is not None and not last["id"]:
                last = None

            profile = {
                "user": str(pick(d, "User", "user", default=_state["username"])),
                "pic": str(pick(d, "UserPic", "userPic", default="")),
                "memberSince": str(pick(d, "MemberSince", "memberSince", default="")),
                "motto": str(pick(d, "Motto", "motto", default="")),
                "rank": pick(d, "Rank", "rank"),
                "totalRanked": pick(d, "TotalRanked", "totalRanked"),
                "points": to_int(pick(d, "TotalPoints", "totalPoints")),
                "softcorePoints": to_int(pick(d, "TotalSoftcorePoints", "totalSoftcorePoints")),
                "truePoints": to_int(pick(d, "TotalTruePoints", "totalTruePoints")),
            }
            return {
                "ok": True,
                "profile": profile,
                "playing": bool(playing and last),
                "game": last if playing else None,
                "lastGame": last,
                "presence": str(pick(d, "RichPresenceMsg", "richPresenceMsg", default="")),
                "presenceDate": str(presence_date or ""),
                "recent": recent,
            }
        except Exception as e:
            return _err(e)

    async def get_awards(self) -> Dict[str, Any]:
        try:
            d = await _ra("API_GetUserAwards.php", {"u": _state["username"]}, ttl=0)
            counts = {
                "total": to_int(pick(d, "TotalAwardsCount", "totalAwardsCount")),
                "mastery": to_int(pick(d, "MasteryAwardsCount", "masteryAwardsCount")),
                "completion": to_int(pick(d, "CompletionAwardsCount", "completionAwardsCount")),
                "beatenHardcore": to_int(pick(d, "BeatenHardcoreAwardsCount", "beatenHardcoreAwardsCount")),
                "beatenSoftcore": to_int(pick(d, "BeatenSoftcoreAwardsCount", "beatenSoftcoreAwardsCount")),
                "event": to_int(pick(d, "EventAwardsCount", "eventAwardsCount")),
                "site": to_int(pick(d, "SiteAwardsCount", "siteAwardsCount")),
            }
            awards = []
            for a in pick(d, "VisibleUserAwards", "visibleUserAwards", default=[]) or []:
                atype = str(pick(a, "AwardType", "awardType", default=""))
                extra = to_int(pick(a, "AwardDataExtra", "awardDataExtra"))
                if atype == "Mastery/Completion":
                    label = "Mastered" if extra == 1 else "Completed"
                elif atype == "Game Beaten":
                    label = "Beaten (Hardcore)" if extra == 1 else "Beaten (Softcore)"
                else:
                    label = atype or "Award"
                awards.append(
                    {
                        "title": str(pick(a, "Title", "title", default="Award")),
                        "label": label,
                        "console": str(pick(a, "ConsoleName", "consoleName", default="")),
                        "icon": str(pick(a, "ImageIcon", "imageIcon", default="")),
                        "date": str(pick(a, "AwardedAt", "awardedAt", default="")),
                        "gameId": to_int(pick(a, "AwardData", "awardData")) if atype in ("Mastery/Completion", "Game Beaten") else 0,
                    }
                )
            awards.sort(key=lambda a: _parse_date(a["date"]) or 0, reverse=True)
            return {"ok": True, "counts": counts, "awards": awards}
        except Exception as e:
            return _err(e)

    async def get_game(self, game_id: int) -> Dict[str, Any]:
        try:
            progress = await _ra(
                "API_GetGameInfoAndUserProgress.php",
                {"g": game_id, "u": _state["username"], "a": 1},
                ttl=0,  # unlock status must be current
            )
            # The progress endpoint omits achievement types (missable / progression / win
            # condition), but the extended endpoint includes them. Types are best effort.
            types: Dict[str, Optional[str]] = {}
            typed = False
            parent_id = None
            try:
                ext = await _ra("API_GetGameExtended.php", {"i": game_id}, ttl=300)
                parent_id = pick(ext, "ParentGameID", "parentGameId")
                for k, a in _iter_achievements(pick(ext, "Achievements", "achievements", default={})):
                    aid = str(pick(a, "ID", "id", default=k))
                    types[aid] = _norm_type(pick(a, "type", "Type"))
                    typed = True
            except RAError as e:
                decky.logger.warning(f"Extended game info unavailable for {game_id}: {e.message}")

            players = max(
                to_int(pick(progress, "NumDistinctPlayers", "numDistinctPlayers")),
                to_int(pick(progress, "NumDistinctPlayersCasual", "numDistinctPlayersCasual")),
                1,
            )
            achievements = []
            for k, a in _iter_achievements(pick(progress, "Achievements", "achievements", default={})):
                aid = to_int(pick(a, "ID", "id", default=k))
                title = str(pick(a, "Title", "title", default="Achievement"))
                atype = types.get(str(aid))
                earned = pick(a, "DateEarned", "dateEarned")
                earned_hc = pick(a, "DateEarnedHardcore", "dateEarnedHardcore")
                awarded = to_int(pick(a, "NumAwarded", "numAwarded"))
                achievements.append(
                    {
                        "id": aid,
                        "title": title,
                        "description": str(pick(a, "Description", "description", default="")),
                        "points": to_int(pick(a, "Points", "points")),
                        "truePoints": to_int(pick(a, "TrueRatio", "trueRatio")),
                        "badge": str(pick(a, "BadgeName", "badgeName", default="00000")),
                        "order": to_int(pick(a, "DisplayOrder", "displayOrder")),
                        "type": atype,
                        "missable": atype == "missable" or bool(re.search(r"\[m\]", title, re.I)),
                        "unlocked": bool(earned or earned_hc),
                        "hardcore": bool(earned_hc),
                        "dateEarned": str(earned_hc or earned) if (earned or earned_hc) else None,
                        "numAwarded": awarded,
                        "rarity": round(awarded * 100.0 / players, 2),
                    }
                )
            achievements.sort(key=lambda x: (x["order"], x["id"]))
            unlocked = [a for a in achievements if a["unlocked"]]
            return {
                "ok": True,
                "id": to_int(pick(progress, "ID", "id", default=game_id)),
                "title": str(pick(progress, "Title", "title", default="Unknown game")),
                "console": str(pick(progress, "ConsoleName", "consoleName", default="")),
                "icon": str(pick(progress, "ImageIcon", "imageIcon", default="")),
                "parentId": to_int(parent_id) or None,
                "players": players,
                "typed": typed,
                "totalCount": len(achievements),
                "unlockedCount": len(unlocked),
                "pointsTotal": sum(a["points"] for a in achievements),
                "pointsEarned": sum(a["points"] for a in unlocked),
                "achievements": achievements,
            }
        except Exception as e:
            return _err(e)

    async def get_leaderboards(self, game_id: int) -> Dict[str, Any]:
        try:
            d = await _ra("API_GetGameLeaderboards.php", {"i": game_id, "c": 500}, ttl=300)
            out = []
            for lb in pick(d, "Results", "results", default=[]) or []:
                top = pick(lb, "TopEntry", "topEntry")
                out.append(
                    {
                        "id": to_int(pick(lb, "ID", "id")),
                        "title": str(pick(lb, "Title", "title", default="Leaderboard")).strip(),
                        "description": str(pick(lb, "Description", "description", default="")),
                        "format": str(pick(lb, "Format", "format", default="")),
                        "lowerIsBetter": bool(pick(lb, "RankAsc", "rankAsc", default=False)),
                        "topUser": str(pick(top, "User", "user", default="")) if top else "",
                        "topScore": str(pick(top, "FormattedScore", "formattedScore", "Score", "score", default="")) if top else "",
                    }
                )
            return {"ok": True, "leaderboards": out}
        except Exception as e:
            return _err(e)

    async def get_leaderboard_entries(self, leaderboard_id: int, count: int = 25, offset: int = 0) -> Dict[str, Any]:
        try:
            d = await _ra(
                "API_GetLeaderboardEntries.php",
                {"i": leaderboard_id, "c": count, "o": offset},
                ttl=120,
            )
            results = pick(d, "Results", "results", default=[]) or []
            entries = [
                {
                    "rank": to_int(pick(r, "Rank", "rank")),
                    "user": str(pick(r, "User", "user", default="")),
                    "score": str(pick(r, "FormattedScore", "formattedScore", "Score", "score", default="")),
                    "date": str(pick(r, "DateSubmitted", "dateSubmitted", default="")),
                }
                for r in results
            ]
            return {"ok": True, "total": to_int(pick(d, "Total", "total", default=len(entries))), "entries": entries}
        except Exception as e:
            return _err(e)

    async def get_comments(self, kind: str, target_id: int, count: int = 20, offset: int = 0) -> Dict[str, Any]:
        t = COMMENT_KINDS.get(kind)
        if t is None:
            return {"ok": False, "error": "Unknown comment type."}
        try:
            d = await _ra(
                "API_GetComments.php",
                {"i": target_id, "t": t, "c": count, "o": offset, "sort": "-submitted"},
                ttl=60,
            )
            results = pick(d, "Results", "results", default=[]) or []
            comments = [
                {
                    "user": str(pick(r, "User", "user", default="Unknown")),
                    "date": str(pick(r, "Submitted", "submitted", default="")),
                    "text": str(pick(r, "CommentText", "commentText", default="")),
                }
                for r in results
            ]
            comments.sort(key=lambda c: _parse_date(c["date"]) or 0, reverse=True)
            return {"ok": True, "total": to_int(pick(d, "Total", "total", default=len(comments))), "comments": comments}
        except Exception as e:
            return _err(e)

    async def get_consoles(self) -> Dict[str, Any]:
        try:
            d = await _ra("API_GetConsoleIDs.php", {"a": 1, "g": 1}, ttl=86400)
            out = []
            for c in d if isinstance(d, list) else []:
                if pick(c, "IsGameSystem", "isGameSystem") is False or pick(c, "Active", "active") is False:
                    continue
                cid = to_int(pick(c, "ID", "id"))
                name = str(pick(c, "Name", "name", default=""))
                if cid and name:
                    out.append({"id": cid, "name": name})
            out.sort(key=lambda c: c["name"].lower())
            return {"ok": True, "consoles": out}
        except Exception as e:
            return _err(e)

    async def search_games(self, console_id: int, query: str, limit: int = 60) -> Dict[str, Any]:
        """Searches one system's game list by name. The list is downloaded once per system
        and cached on disk, as RetroAchievements asks of clients for this endpoint."""
        try:
            q = _norm_search(query)
            tokens = q.split()
            if not tokens:
                return {"ok": True, "total": 0, "games": []}
            games = await _game_list(to_int(console_id))
            scored = []
            for g in games:
                t = _norm_search(g["title"])
                if all(tok in t for tok in tokens):
                    scored.append(((0 if t.startswith(q) else 1, t.find(tokens[0]), len(t)), g))
            scored.sort(key=lambda x: x[0])
            return {"ok": True, "total": len(scored), "games": [g for _, g in scored[:limit]]}
        except Exception as e:
            return _err(e)

    async def get_subsets(self, game_id: int) -> Dict[str, Any]:
        try:
            ext = await _ra("API_GetGameExtended.php", {"i": game_id}, ttl=300)
            title = str(pick(ext, "Title", "title", default=""))
            console_id = to_int(pick(ext, "ConsoleID", "consoleId"))
            parent_id = to_int(pick(ext, "ParentGameID", "parentGameId"))
            is_subset = "[subset" in title.lower() or bool(parent_id)
            base = re.split(r"\s*\[Subset", title, maxsplit=1, flags=re.I)[0].strip()
            if not console_id or not base:
                return {"ok": True, "parent": None, "subsets": []}

            games = await _game_list(console_id)
            prefix = (base + " [subset").lower()
            parent = None
            subsets = []
            for g in games:
                if g["id"] == game_id:
                    continue
                gt = g["title"].strip()
                if is_subset and (g["id"] == parent_id or gt.lower() == base.lower()):
                    parent = g
                elif gt.lower().startswith(prefix):
                    subsets.append(g)
            subsets.sort(key=lambda g: g["title"].lower())
            return {"ok": True, "parent": parent, "subsets": subsets}
        except Exception as e:
            return _err(e)

    async def _main(self):
        os.makedirs(decky.DECKY_PLUGIN_SETTINGS_DIR, exist_ok=True)
        os.makedirs(GAMELIST_DIR, exist_ok=True)
        _load_settings()
        decky.logger.info(f"CheevoViewer {VERSION} started")

    async def _unload(self):
        decky.logger.info("CheevoViewer unloaded")

    async def _uninstall(self):
        decky.logger.info("CheevoViewer uninstalled")
