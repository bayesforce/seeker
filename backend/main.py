from fastapi import FastAPI

app = FastAPI(title="Seeker API")


@app.get("/api")
def welcome() -> dict[str, str]:
    return {"message": "Welcome to the Seeker API."}
