from flask import Flask, render_template, request, jsonify
import os
import requests

app = Flask(__name__)

@app.get("/")
def home():
    return render_template("index.html")

@app.get("/health")
def health():
    return jsonify({"ok": True})

@app.post("/api/advice")
def advice():
    """Gemini APIはサーバー側から呼び出す。APIキーをブラウザに置かない。"""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        return jsonify({
            "advice": "まずは毎日同じくらいの時刻に起きることを意識してみよう。記録を続けると、自分の睡眠リズムが見えてくるよ。",
            "demo": True
        })
    body = request.get_json(silent=True) or {}
    sleep_hours = body.get("sleep_hours")
    sleepiness = body.get("sleepiness")
    # 個人を特定できる情報はAIへ送らず、必要最小限の記録だけ送る。
    prompt = (
        "あなたは中高生向けの睡眠習慣サポートAIです。診断や治療の指示はせず、"
        "責めない穏やかな日本語で、実行しやすい一般的な提案を2〜3文で返してください。"
        f"昨夜の睡眠時間: {sleep_hours}時間。日中の眠気(1〜5): {sleepiness}。"
        "強い眠気が続く場合は保護者や医療専門家に相談するよう促してください。"
    )
    url = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent"
    try:
        response = requests.post(
            url,
            params={"key": api_key},
            json={"contents": [{"parts": [{"text": prompt}]}]},
            timeout=20
        )
        response.raise_for_status()
        data = response.json()
        answer = data["candidates"][0]["content"]["parts"][0]["text"]
        return jsonify({"advice": answer, "demo": False})
    except Exception:
        app.logger.exception("Gemini request failed")
        return jsonify({"error": "アドバイスを取得できませんでした。少し時間をおいて試してください。"}), 502

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
