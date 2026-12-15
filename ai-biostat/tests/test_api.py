"""Автотесты: python -m pytest -q"""
import os, tempfile, importlib
os.environ["AIB_DB"] = os.path.join(tempfile.mkdtemp(), "test.db")
from fastapi.testclient import TestClient
from app import db
from app.security import hash_password
from app import main
importlib.reload(main)

def make(code, role, pwd="123456", grp="G1", groups=("*",), consent=True):
    """Преподаватель по умолчанию — главный (видит все группы); groups=… — закреплённые группы.
    consent — студент/специалист дал согласие на участие (иначе его нет в аналитике и выгрузках)."""
    h, s = hash_password(pwd)
    with db.connect() as con:
        con.execute("INSERT OR REPLACE INTO participants(code,pwd_hash,salt,role,grp,lang) VALUES(?,?,?,?,?,?)", (code, h, s, role, grp, "ru"))
        if role == "teacher":
            con.execute("DELETE FROM teacher_groups WHERE teacher=?", (code,))
            con.executemany("INSERT INTO teacher_groups VALUES(?,?)", [(code, g) for g in groups])
        con.execute("DELETE FROM consents WHERE code=?", (code,))
        if role != "teacher" and consent:
            con.execute("INSERT INTO consents VALUES(?,?,?,?)", (code, 1, "test", 0))

def client(code, pwd="123456"):
    c = TestClient(main.app)
    assert c.post("/api/login", json={"code": code, "password": pwd}).status_code == 200
    return c

def test_login_and_wrong_password():
    make("P-1", "student")
    c = TestClient(main.app)
    assert c.post("/api/login", json={"code": "P-1", "password": "000000"}).status_code == 401
    assert c.get("/api/me").status_code == 401
    c = client("p-1")                           # регистр кода не важен
    assert c.get("/api/me").json()["role"] == "student"

def test_progress_saved_and_attempt_status():
    make("P-2", "student")
    c = client("P-2")
    st = {"diagDone": True, "cases": {"21": {"step": 10, "maxStep": 10, "score": 88, "grade": "B+"}}}
    assert c.put("/api/state", json={"state": st}).status_code == 200
    assert c.get("/api/state").json()["state"]["cases"]["21"]["score"] == 88
    make("T-1", "teacher")
    t = client("T-1")
    row = [p for p in t.get("/api/teacher/overview").json()["people"] if p["code"] == "P-2"][0]
    assert row["status"] == "completed" and row["score"] == 88

def test_dispute_flow_and_permissions():
    make("P-3", "student"); make("T-2", "teacher")
    s, t = client("P-3"), client("T-2")
    assert s.get("/api/teacher/overview").status_code == 403
    assert s.post("/api/disputes", json={"case_id": "21", "step": "Шаг 7", "text": "прошу пересмотреть", "ai_score": 70}).status_code == 200
    d = [x for x in t.get("/api/teacher/overview").json()["disputes"] if x["code"] == "P-3"][0]
    assert t.post(f"/api/teacher/disputes/{d['id']}", json={"decision": "change", "new_score": 80, "reason": ""}).status_code == 400
    assert t.post(f"/api/teacher/disputes/{d['id']}", json={"decision": "change", "new_score": 80, "reason": "Ограничение указано"}).status_code == 200
    assert s.get("/api/disputes/mine").json()[0]["new_score"] == 80

def test_export_has_codes_only():
    make("T-3", "teacher")
    t = client("T-3")
    r = t.get("/api/teacher/export/attempts.csv")
    assert r.status_code == 200 and "code;case_id" in r.text

def test_no_names_in_system():
    """Имён в системе нет (решение автора 01.12.2026): профиль с ФИО убран, сервер имена не принимает и не отдаёт."""
    make("P-9", "student"); make("T-9", "teacher")
    s, t = client("P-9"), client("T-9")
    assert s.put("/api/profile", json={"first_name": "Айгерим", "last_name": "Тестова"}).status_code in (404, 405)
    me = s.get("/api/me").json()
    assert "first_name" not in me and "last_name" not in me
    row = [p for p in t.get("/api/teacher/overview").json()["people"] if p["code"] == "P-9"][0]
    assert "last_name" not in row

def test_teacher_imports_participants_and_resets_password():
    make("T-5", "teacher"); make("P-5", "student")
    t = client("T-5")
    csv_text = "﻿code;role;group;lang\np-1001;student;KZ-301;kk\nP-1002;specialist;SPEC-1;ru\nP-5;student;G1;kk\nP-1003;admin;G1;kk\n"
    r = t.post("/api/teacher/participants/import", json={"csv": csv_text}).json()
    assert [a["code"] for a in r["added"]] == ["P-1001", "P-1002"]
    assert r["skipped"] == ["P-5"] and len(r["errors"]) == 1
    client("P-1001", r["added"][0]["password"])               # выданный пароль работает
    pwd = t.post("/api/teacher/participants/p-1001/reset").json()["password"]
    client("P-1001", pwd)
    assert t.post("/api/teacher/participants/T-5/reset").status_code == 400
    assert t.post("/api/teacher/participants/NOPE/reset").status_code == 404
    s = client("P-5")
    assert s.post("/api/teacher/participants/import", json={"csv": csv_text}).status_code == 403

def test_change_own_password():
    make("T-7", "teacher")
    t, other = client("T-7"), client("T-7")
    assert t.put("/api/password", json={"old_password": "000000", "new_password": "Biostat2026"}).status_code == 400
    assert t.put("/api/password", json={"old_password": "123456", "new_password": "123"}).status_code == 400
    assert t.put("/api/password", json={"old_password": "123456", "new_password": "Biostat2026"}).status_code == 200
    assert t.get("/api/me").status_code == 200                 # текущая сессия жива
    assert other.get("/api/me").status_code == 401             # другие закрыты
    client("T-7", "Biostat2026")
    assert TestClient(main.app).post("/api/login", json={"code": "T-7", "password": "123456"}).status_code == 401

def test_teacher_creates_group_with_auto_codes():
    make("T-8", "teacher"); make("P-1500", "student")
    t = client("T-8")
    r = t.post("/api/teacher/participants/group", json={"group": "KZ-302", "count": 3, "role": "student", "lang": "kk"}).json()
    codes = [a["code"] for a in r["added"]]
    assert codes == ["P-1501", "P-1502", "P-1503"]               # после самого большого занятого номера
    assert all(a["group"] == "KZ-302" and len(a["password"]) == 6 for a in r["added"])
    client("P-1502", r["added"][1]["password"])
    s = t.post("/api/teacher/participants/group", json={"group": "SPEC-2", "count": 1, "role": "specialist", "lang": "ru"}).json()
    assert s["added"][0]["code"].startswith("S-")
    assert t.post("/api/teacher/participants/group", json={"group": "", "count": 3}).status_code == 400
    assert t.post("/api/teacher/participants/group", json={"group": "X", "count": 500}).status_code == 400
    assert t.post("/api/teacher/participants/group", json={"group": "X", "count": 1, "role": "teacher"}).status_code == 400

def test_teacher_analytics_codes_only_and_trainer():
    make("P-20", "student"); make("T-20", "teacher")
    s, t = client("P-20"), client("T-20")
    assert s.get("/api/teacher/analytics").status_code == 403
    st = {"diagDone": True, "trainer": {"t1": {"verdict": "wrong", "reason": "x", "ok": True, "tries": 1}},
          "cases": {"21": {"step": 10, "maxStep": 10, "score": 70, "flags": [4]}}}
    assert s.put("/api/state", json={"state": st}).status_code == 200
    assert s.post("/api/diagnostic", json={"variant": "A", "answers": [1], "pct": {"Биостатистика": 72}}).status_code == 200
    a = t.get("/api/teacher/analytics").json()
    me = [p for p in a["people"] if p["code"] == "P-20"][0]
    assert me["last_active"] and me["grp"] == "G1"
    att = [x for x in a["attempts"] if x["code"] == "P-20"][0]
    assert att["progress"]["flags"] == [4] and att["score"] == 70
    assert a["diagnostics"]["P-20"]["Биостатистика"] == 72
    assert a["trainer"]["P-20"]["t1"]["ok"] is True


def test_teacher_sees_only_assigned_groups():
    make("P-31", "student", grp="A1"); make("P-32", "student", grp="B1")
    make("T-31", "teacher", groups=("A1",)); make("T-32", "teacher", groups=())
    for code in ("P-31", "P-32"):
        c = client(code)
        c.put("/api/state", json={"state": {"cases": {"21": {"step": 10, "maxStep": 10, "score": 50}}}})
        c.post("/api/disputes", json={"case_id": "21", "step": "Шаг 7", "text": "x", "ai_score": 50})
    t = client("T-31")
    assert t.get("/api/me").json()["scope"] == ["A1"]
    ov = t.get("/api/teacher/overview").json()
    assert {p["code"] for p in ov["people"]} == {"P-31"}
    assert {d["code"] for d in ov["disputes"]} == {"P-31"}
    an = t.get("/api/teacher/analytics").json()
    assert {p["code"] for p in an["people"]} == {"P-31"} and {a["code"] for a in an["attempts"]} == {"P-31"}
    assert "P-32" not in t.get("/api/teacher/export/attempts.csv").text
    assert t.post("/api/teacher/participants/P-32/reset").status_code == 404
    assert t.post("/api/teacher/participants/P-31/reset").status_code == 200
    assert t.post("/api/teacher/confirm/P-32/21").status_code == 404
    other = [d for d in client("T-1").get("/api/teacher/overview").json()["disputes"] if d["code"] == "P-32"][0]
    assert t.post(f"/api/teacher/disputes/{other['id']}", json={"decision": "keep", "reason": "x"}).status_code == 404
    assert t.post("/api/teacher/participants/group", json={"group": "B1", "count": 1}).status_code == 403
    csv_text = "\n".join(["code;role;group;lang", "P-33;student;B1;ru", "T-33;teacher;A1;ru", "P-34;student;A1;ru"])
    r = t.post("/api/teacher/participants/import", json={"csv": csv_text}).json()
    assert [a["code"] for a in r["added"]] == ["P-34"] and len(r["errors"]) == 2
    assert t.get("/api/teacher/teachers").status_code == 403
    assert client("T-32").get("/api/teacher/overview").json()["people"] == []   # без групп — никого
    tl = {x["code"]: x["groups"] for x in client("T-1").get("/api/teacher/teachers").json()}
    assert tl["T-31"] == ["A1"] and tl["T-1"] == ["*"]


def test_existing_teachers_become_admin_on_upgrade():
    with db.connect() as con:
        con.execute("DROP TABLE teacher_groups")
    make("T-40", "student")                       # заглушка, чтобы был кто-то ещё
    with db.connect() as con:
        con.execute("UPDATE participants SET role='teacher' WHERE code='T-40'")
    db.init()
    with db.connect() as con:
        assert con.execute("SELECT grp FROM teacher_groups WHERE teacher='T-40'").fetchone()["grp"] == "*"


def test_exit_diagnostic_opened_per_group():
    make("P-50", "student", grp="E1"); make("P-51", "student", grp="E2")
    make("T-50", "teacher", groups=("E1",)); make("T-51", "teacher")
    s1, s2, t, admin = client("P-50"), client("P-51"), client("T-50"), client("T-51")
    assert s1.get("/api/me").json()["exit_open"] is False
    body = {"variant": "B", "answers": [1], "pct": {"Биостатистика": 80}}
    assert s1.post("/api/diagnostic", json=body).status_code == 403          # ещё закрыта
    assert s1.post("/api/diagnostic", json={"variant": "A", "answers": [0], "pct": {"Биостатистика": 40}}).status_code == 200
    assert t.post("/api/teacher/diagnostics/exit", json={"group": "E2", "open": True}).status_code == 403  # чужая группа
    assert t.post("/api/teacher/diagnostics/exit", json={"group": "E1", "open": True}).status_code == 200
    assert s1.get("/api/me").json()["exit_open"] is True
    assert s2.get("/api/me").json()["exit_open"] is False
    assert s1.post("/api/diagnostic", json=body).status_code == 200
    assert s2.post("/api/diagnostic", json=body).status_code == 403
    st = {r["grp"]: r for r in t.get("/api/teacher/diagnostics").json()}
    assert list(st) == ["E1"] and st["E1"]["entry_done"] == 1 and st["E1"]["exit_done"] == 1 and st["E1"]["exit_open"] is True
    assert "E2" in {r["grp"] for r in admin.get("/api/teacher/diagnostics").json()}
    an = admin.get("/api/teacher/analytics").json()
    assert an["diagnostics"]["P-50"]["Биостатистика"] == 40 and an["exit"]["P-50"]["Биостатистика"] == 80
    assert t.post("/api/teacher/diagnostics/exit", json={"group": "E1", "open": False}).status_code == 200
    assert s1.get("/api/me").json()["exit_open"] is False
    assert admin.get("/api/teacher/export/diagnostics.csv").text.count("P-50") == 2
    # v0.31.0: завершил кейс (шаг 10) — итоговая открыта ему самому, без кнопки преподавателя
    assert s2.put("/api/state", json={"state": {"cases": {"11": {"step": 5, "maxStep": 5}}}}).status_code == 200
    assert s2.get("/api/me").json()["exit_open"] is False
    assert s2.put("/api/state", json={"state": {"cases": {"11": {"step": 10, "maxStep": 10, "score": 70}}}}).status_code == 200
    assert s2.get("/api/me").json()["exit_open"] is True
    assert s2.post("/api/diagnostic", json=body).status_code == 200
    e2 = {r["grp"]: r for r in admin.get("/api/teacher/diagnostics").json()}["E2"]
    assert e2["case_done"] == 1 and e2["exit_open"] is False


def test_case_editor_texts_history_and_permissions():
    make("P-60", "student"); make("T-60", "teacher"); make("T-61", "teacher", groups=("G1",))
    s, admin, other = client("P-60"), client("T-60"), client("T-61")
    assert s.get("/api/cases/edits").json() == {}
    body = {"texts": {"situation.paragraphs.0": "Новый текст ситуации", "method.options.2": "χ²-критерий"}}
    assert other.put("/api/teacher/cases/21/kk", json=body).status_code == 403          # не главный
    assert s.put("/api/teacher/cases/21/kk", json=body).status_code == 403              # студент
    assert admin.put("/api/teacher/cases/99/kk", json=body).status_code == 404
    assert admin.put("/api/teacher/cases/21/xx", json=body).status_code == 404
    assert admin.put("/api/teacher/cases/21/kk", json={"texts": {"bad key!": "x"}}).status_code == 400
    assert admin.put("/api/teacher/cases/21/kk", json={"texts": {"a": 5}}).status_code == 400
    assert admin.put("/api/teacher/cases/21/kk", json=body).status_code == 200
    assert s.get("/api/cases/edits").json()["21"]["kk"]["method.options.2"] == "χ²-критерий"
    assert admin.put("/api/teacher/cases/21/kk", json={"texts": {}}).status_code == 200   # вернуть исходное
    assert "21" not in s.get("/api/cases/edits").json()
    hist = admin.get("/api/teacher/cases/21/history").json()
    assert len(hist) == 2 and hist[1]["texts"]["situation.paragraphs.0"] == "Новый текст ситуации"
    assert other.put("/api/teacher/case-status/21", json={"status": "biostat"}).status_code == 403
    assert admin.put("/api/teacher/case-status/21", json={"status": "nope"}).status_code == 400
    assert admin.put("/api/teacher/case-status/21", json={"status": "biostat", "note": "отправлено 18.11"}).status_code == 200
    row = [c for c in other.get("/api/teacher/cases").json() if c["case_id"] == "21"][0]
    assert row["status"] == "biostat" and row["saves"] == 2 and row["note"] == "отправлено 18.11"


def test_tutor_chat_saved_blocked_and_limited(monkeypatch):
    from app import tutor
    make("P-70", "student"); make("T-70", "teacher")
    s, t = client("P-70"), client("T-70")
    body = {"case_id": "21", "step": 5, "lang": "kk", "context": "Кейс 21, қадам 5", "messages": [{"role": "user", "content": "χ² деген не?"}]}
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert s.get("/api/tutor/status").json()["enabled"] is False
    assert s.post("/api/tutor", json=body).status_code == 503          # без ключа — выключен
    monkeypatch.setenv("ANTHROPIC_API_KEY", "test")
    seen = {}
    def fake_ask(messages, context, lang="ru"):
        seen["messages"], seen["context"], seen["lang"] = messages, context, lang
        return {"text": "χ² — жиіліктерді салыстыру критерийі.", "refused": False, "input_tokens": 100, "output_tokens": 20}
    monkeypatch.setattr(tutor, "ask", fake_ask)
    r = s.post("/api/tutor", json=body)
    assert r.status_code == 200 and r.json()["reply"].startswith("χ²")
    assert "қазақ" in seen["context"] and seen["messages"][-1]["content"] == "χ² деген не?"
    assert seen["lang"] == "kk"                                          # вопрос без букв языка → язык интерфейса
    assert "ҚАЗАҚ" in tutor.system_prompt("x", "kk") and "РУССКИЙ" in tutor.system_prompt("x", "ru")
    # язык ответа = язык вопроса студента
    d = tutor.detect_lang
    assert d("Корреляция Пирсона деген не?", "ru") == "kk"
    assert d("p-мәні нені білдіреді", "ru") == "kk"
    assert d("Что такое p-значение простыми словами?", "kk") == "ru"
    assert d("What does the confidence interval mean here?", "kk") == "en"
    assert d("t.test(y ~ g)", "kk") == "kk" and d("t.test(y ~ g)", "ru") == "ru"
    r = s.post("/api/tutor", json={**body, "messages": [{"role": "user", "content": "Что такое хи-квадрат?"}]})
    assert r.status_code == 200 and seen["lang"] == "ru"                 # KZ-интерфейс, вопрос по-русски → ru
    assert s.post("/api/tutor", json={**body, "step": 7}).status_code == 403   # закрытый шаг
    assert s.post("/api/tutor", json={**body, "messages": [{"role": "assistant", "content": "x"}]}).status_code == 400
    csv_text = t.get("/api/teacher/export/tutor.csv").text
    assert "χ² деген не?" in csv_text and "P-70" in csv_text and "assistant" in csv_text
    monkeypatch.setattr(tutor, "DAILY_LIMIT", 1)
    assert s.post("/api/tutor", json=body).status_code == 429
    assert s.get("/api/tutor/status").json()["left"] == 0


def test_survey_open_submit_sus_and_export():
    from app.main import sus_score
    best = {f"sus{i}": (5 if i % 2 else 1) for i in range(1, 11)}
    assert sus_score(best) == 100.0 and sus_score({f"sus{i}": 3 for i in range(1, 11)}) == 50.0
    assert sus_score({"sus1": 5}) is None
    make("P-80", "student", grp="S1"); make("P-81", "student", grp="S2")
    make("T-80", "teacher", groups=("S1",)); make("T-81", "teacher")
    s1, s2, t, admin = client("P-80"), client("P-81"), client("T-80"), client("T-81")
    ans = {**best, "part_cases": 5, "part_tutor": 0, "self_method_before": 2, "self_method_now": 4, "open_liked": "Кейсы; удобно"}
    assert s1.get("/api/me").json()["survey_open"] is False
    assert s1.post("/api/survey", json={"answers": ans}).status_code == 403            # ещё закрыт
    assert t.post("/api/teacher/survey/open", json={"group": "S2", "open": True}).status_code == 403
    assert t.post("/api/teacher/survey/open", json={"group": "S1", "open": True}).status_code == 200
    assert s1.get("/api/me").json()["survey_open"] is True
    assert s1.post("/api/survey", json={"answers": {"sus1": 9}}).status_code == 400
    assert s1.post("/api/survey", json={"answers": {"Bad Key": 1}}).status_code == 400
    r = s1.post("/api/survey", json={"answers": ans}); assert r.status_code == 200 and r.json()["sus"] == 100.0
    assert s1.get("/api/survey/mine").json()["done"] is True
    assert s2.post("/api/survey", json={"answers": ans}).status_code == 403
    assert t.post("/api/survey", json={"answers": {**best, "open_liked": "панель"}}).status_code == 200   # преподавателю всегда
    st = t.get("/api/teacher/survey").json()
    assert [g["grp"] for g in st["groups"]] == ["S1"] and st["groups"][0]["done"] == 1 and st["groups"][0]["sus_avg"] == 100.0
    assert st["mine_done"] is True
    csv_t = t.get("/api/teacher/export/survey.csv").text
    assert "P-80" in csv_t and "T-80" not in csv_t and "self_method_now" in csv_t and "Кейсы; удобно" in csv_t
    assert "T-80" in admin.get("/api/teacher/export/survey.csv").text           # ответы преподавателей — главному


def test_survey_export_columns_in_question_order():
    make("P-90", "student", grp="S9"); make("T-90", "teacher")
    s, t = client("P-90"), client("T-90")
    t.post("/api/teacher/survey/open", json={"group": "S9", "open": True})
    ans = {**{f"fa{i}": 1 for i in range(1, 13)}, **{f"fb{i}": 3 for i in range(1, 13)}, **{f"sus{i}": 3 for i in range(1, 11)},
           "self_ai_before": 2, "self_ai_now": 4, "open_opinion": "ok"}
    assert s.post("/api/survey", json={"answers": ans}).status_code == 200
    header = t.get("/api/teacher/export/survey.csv").text.lstrip("\ufeff").splitlines()[0].split(";")
    cols = header[5:]
    assert cols[:3] == ["fa1", "fa2", "fa3"] and cols.index("fa10") == 9 and cols.index("fb1") == 12
    assert cols.index("sus1") < cols.index("sus10") < cols.index("self_ai_before") < cols.index("open_opinion")


def test_custom_cases_builder_publish_and_visibility(monkeypatch):
    make("T-70", "teacher"); make("T-71", "teacher", groups=("G1",)); make("P-70", "student")
    admin, other, s = client("T-70"), client("T-71"), client("P-70")
    spec = {"program": "med", "status": "draft", "csv": "id,x\n1,2", "text": {"ru": {"title": "Новый кейс"}}}
    assert other.post("/api/teacher/custom-cases", json={"spec": spec}).status_code == 403     # не главный
    assert s.post("/api/teacher/custom-cases", json={"spec": spec}).status_code == 403
    assert admin.post("/api/teacher/custom-cases", json={"spec": {**spec, "program": "x"}}).status_code == 400
    cid = admin.post("/api/teacher/custom-cases", json={"spec": spec}).json()["id"]
    assert int(cid) >= 101
    assert s.get("/api/cases/custom").json() == []                       # черновик студенту не виден
    assert [c["id"] for c in other.get("/api/cases/custom").json()] == [cid]   # преподавателю виден
    assert admin.put(f"/api/teacher/custom-cases/{cid}", json={"spec": {**spec, "status": "published"}}).status_code == 200
    got = s.get("/api/cases/custom").json()
    assert got[0]["id"] == cid and got[0]["status"] == "published" and got[0]["text"]["ru"]["title"] == "Новый кейс"
    assert admin.delete(f"/api/teacher/custom-cases/{cid}").status_code == 409   # опубликованный не удаляется
    admin.put(f"/api/teacher/custom-cases/{cid}", json={"spec": spec})
    assert admin.delete(f"/api/teacher/custom-cases/{cid}").status_code == 200
    assert admin.put(f"/api/teacher/custom-cases/{cid}", json={"spec": spec}).status_code == 404
    # перевод без ключа API — понятная ошибка
    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    assert admin.post("/api/teacher/custom-cases/translate", json={"source": "ru", "target": "kk", "texts": {"a": "б"}}).status_code == 503


def test_survey_umux_lite_score_for_students():
    from app.main import sus_score
    assert sus_score({"umux1": 7, "umux2": 7}) == 87.9           # 0.65 × 100 + 22.9
    assert sus_score({"umux1": 1, "umux2": 1}) == 22.9
    assert sus_score({"umux1": 4, "umux2": 9}) is None           # вне шкалы 1–7
    assert sus_score({f"sus{i}": 5 if i % 2 else 1 for i in range(1, 11)}) == 100.0   # SUS преподавателя как раньше


def test_survey_accepts_umux_scale_to_7():
    make("T-80", "teacher"); make("P-80", "student", grp="UM1")
    t, s = client("T-80"), client("P-80")
    t.post("/api/teacher/survey/open", json={"group": "UM1", "open": True})
    r = s.post("/api/survey", json={"answers": {"u1": 5, "umux1": 7, "umux2": 6}})
    assert r.status_code == 200 and r.json()["sus"] == round(0.65 * (11 / 12 * 100) + 22.9, 1)
    assert s.post("/api/survey", json={"answers": {"u1": 7}}).status_code == 400        # обычные шкалы — до 5


def test_consent_excludes_from_research_data():
    make("P-90", "student", grp="C1", consent=False); make("P-91", "student", grp="C1", consent=False)
    make("T-90", "teacher")
    a, b, t = client("P-90"), client("P-91"), client("T-90")
    assert a.get("/api/me").json()["consent"] is None                       # ещё не отвечал → экран согласия
    assert a.post("/api/consent", json={"agree": True, "version": "1.0"}).status_code == 200
    assert b.post("/api/consent", json={"agree": False, "version": "1.0"}).status_code == 200
    assert a.get("/api/me").json()["consent"] is True and b.get("/api/me").json()["consent"] is False
    assert t.post("/api/consent", json={"agree": True}).status_code == 400  # преподаватель согласие не даёт
    body = {"variant": "A", "answers": [1], "pct": {"Биостатистика": 50}}
    assert a.post("/api/diagnostic", json=body).status_code == 200
    assert b.post("/api/diagnostic", json=body).status_code == 200          # учиться без согласия можно
    an = t.get("/api/teacher/analytics").json()
    codes = {p["code"] for p in an["people"]}
    assert "P-90" in codes and "P-91" in codes and "P-91" in an["diagnostics"]   # учёбу преподаватель видит всю (v0.39.1)
    assert {p["code"]: p["agreed"] for p in an["people"] if p["grp"] == "C1"} == {"P-90": 1, "P-91": 0}
    assert sorted(c["agreed"] for c in an["consent"] if c["grp"] == "C1") == [0, 1]
    csv = t.get("/api/teacher/export/diagnostics.csv").text
    assert "P-90" in csv and "P-91" not in csv
    cons = t.get("/api/teacher/export/consents.csv").text
    assert "P-90" in cons and "P-91" in cons
    st = {r["grp"]: r for r in t.get("/api/teacher/diagnostics").json()}["C1"]
    assert st["consent_yes"] == 1 and st["consent_no"] == 1
    assert b.post("/api/consent", json={"agree": True, "version": "1.0"}).status_code == 200   # передумал
    assert "P-91" in t.get("/api/teacher/export/diagnostics.csv").text
