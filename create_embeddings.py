import os
import json
import pyodbc
from dotenv import load_dotenv
from openai import OpenAI

# --------------------------------------------------
# Load environment variables
# --------------------------------------------------
load_dotenv()

OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")

DB_SERVER = os.getenv("DB_SERVER")
DB_NAME = os.getenv("DB_NAME")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")

# --------------------------------------------------
# OpenAI client
# --------------------------------------------------
client = OpenAI(api_key=OPENAI_API_KEY)

# --------------------------------------------------
# SQL Server connection
# --------------------------------------------------
conn = pyodbc.connect(
    f"DRIVER={{ODBC Driver 17 for SQL Server}};"
    f"SERVER={DB_SERVER};"
    f"DATABASE={DB_NAME};"
    f"UID={DB_USER};"
    f"PWD={DB_PASSWORD}",
    autocommit=True
)

cursor = conn.cursor()

# --------------------------------------------------
# Fetch rows needing embeddings
# --------------------------------------------------
select_sql = """
SELECT CHUNK_ID, CHUNK_TEXT
FROM VECTOR_STORE
WHERE EMBEDDING IS NULL
"""

cursor.execute(select_sql)
rows = cursor.fetchall()

print(f"Found {len(rows)} chunks to embed")

# --------------------------------------------------
# Generate embeddings and update table
# --------------------------------------------------
update_sql = """
UPDATE VECTOR_STORE
SET EMBEDDING = ?
WHERE CHUNK_ID = ?
"""

for chunk_id, chunk_text in rows:
    if not chunk_text:
        continue

    try:
        response = client.embeddings.create(
            model="text-embedding-3-small",   # cost-effective & accurate
            input=chunk_text
        )

        embedding_vector = response.data[0].embedding

        # Store as JSON string
        embedding_json = json.dumps(embedding_vector)

        cursor.execute(update_sql, embedding_json, chunk_id)

        print(f"✓ Embedded CHUNK_ID = {chunk_id}")
    except Exception as e:
        print(f"✗ Error embedding CHUNK_ID = {chunk_id}: {str(e)}")

# --------------------------------------------------
# Cleanup
# --------------------------------------------------
cursor.close()
conn.close()

print("✅ VECTOR_STORE embedding update complete")
