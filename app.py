import os
import json
import numpy as np
import pyodbc
from dotenv import load_dotenv
from openai import OpenAI
from flask import Flask, render_template, jsonify, request

# Load environment variables
load_dotenv()

app = Flask(__name__, template_folder='templates', static_folder='static')

# Environment variables
OPENAI_API_KEY = os.getenv("OPENAI_API_KEY")
DB_SERVER = os.getenv("DB_SERVER")
DB_NAME = os.getenv("DB_NAME")
DB_USER = os.getenv("DB_USER")
DB_PASSWORD = os.getenv("DB_PASSWORD")

# Initialize OpenAI client
client = OpenAI(api_key=OPENAI_API_KEY)

def get_db_connection():
    """Create and return a database connection"""
    return pyodbc.connect(
        f"DRIVER={{ODBC Driver 17 for SQL Server}};"
        f"SERVER={DB_SERVER};"
        f"DATABASE={DB_NAME};"
        f"UID={DB_USER};"
        f"PWD={DB_PASSWORD}"
    )

@app.route('/')
def index():
    """Serve the base index.html page"""
    return render_template('index.html')

@app.route('/api/dummy', methods=['GET'])
def dummy_api():
    """Dummy API endpoint"""
    return jsonify({
        'status': 'success',
        'message': 'This is a dummy API endpoint',
        'data': {
            'id': 1,
            'name': 'Sample Data',
            'timestamp': '2026-01-30'
        }
    })

@app.route('/api/planner', methods=['POST'])
def planner():
    """Process user input through the planner"""
    try:
        # Get user input from request
        data = request.get_json()
        user_input = data.get('user_input', '')
        
        if not user_input:
            return jsonify({
                'status': 'error',
                'message': 'user_input is required'
            }), 400
        
        # Load planner template
        try:
            with open("Planner.md", "r", encoding="utf-8") as f:
                sql_prompt_template = f.read()
        except FileNotFoundError:
            return jsonify({
                'status': 'error',
                'message': 'Planner.md template not found'
            }), 500
        
        # Prepare prompt and call OpenAI
        final_prompt = sql_prompt_template.replace("{{USER_INPUT}}", user_input)
        
        response = client.chat.completions.create(
            model="gpt-4o-mini",
            messages=[
                {"role": "system", "content": final_prompt}
            ],
            temperature=0
        )
        
        planner_steps = response.choices[0].message.content
        
        # Insert into database
        conn = get_db_connection()
        cursor = conn.cursor()
        
        insert_sql = """
        SET NOCOUNT OFF;
        INSERT INTO UserRequest (UserQuery, StepsJson)
        VALUES (?, ?)
        """
        
        cursor.execute(insert_sql, user_input, planner_steps)
        cursor.execute("SELECT MAX(requestID) as RequestID FROM userrequest WHERE UserQuery = ?", user_input)
        request_id = cursor.fetchone()[0]
        
        conn.commit()
        
        # Execute the stored procedure
        exec_cursor = conn.cursor()
        exec_cursor.execute("EXEC dbo.LoadExecuter @RequestID = ?", request_id)
        
        rows = exec_cursor.fetchall()
        columns = [col[0] for col in exec_cursor.description] if exec_cursor.description else []
        data = [dict(zip(columns, row)) for row in rows]
        
        response_data = {
            "request_id": request_id,
            "status": "SUCCESS",
            "planner_steps": planner_steps,
            "data": data
        }
        
        exec_cursor.close()
        cursor.close()
        conn.commit()
        conn.close()
        
        return jsonify(response_data), 200
    
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/request/<int:request_id>', methods=['GET'])
def get_request_status(request_id):
    """Get the status and results of a request"""
    try:
        conn = get_db_connection()
        cursor = conn.cursor()
        
        # Get request details
        cursor.execute("""
            SELECT requestID, UserQuery, StepsJson, CreatedDate
            FROM UserRequest
            WHERE requestID = ?
        """, request_id)
        
        request_row = cursor.fetchone()
        if not request_row:
            cursor.close()
            conn.close()
            return jsonify({
                'status': 'error',
                'message': 'Request not found'
            }), 404
        
        # Execute stored procedure to get results
        exec_cursor = conn.cursor()
        exec_cursor.execute("EXEC dbo.LoadExecuter @RequestID = ?", request_id)
        
        rows = exec_cursor.fetchall()
        columns = [col[0] for col in exec_cursor.description] if exec_cursor.description else []
        data = [dict(zip(columns, row)) for row in rows]
        
        response_data = {
            "request_id": request_row[0],
            "user_query": request_row[1],
            "planner_steps": request_row[2],
            "created_date": str(request_row[3]) if request_row[3] else None,
            "status": "SUCCESS",
            "data": data
        }
        
        exec_cursor.close()
        cursor.close()
        conn.close()
        
        return jsonify(response_data), 200
    
    except Exception as e:
        return jsonify({
            'status': 'error',
            'message': str(e)
        }), 500

@app.route('/api/generate_sql', methods=['POST'])
def generate_sql():
    """Generate SQL for a user query using RAG over the vector store."""
    try:
        payload = request.get_json() or {}
        user_input = payload.get('request', '')
        top_k = int(payload.get('top_k', 5))

        if not user_input:
            return jsonify({'status': 'error', 'message': 'user_input is required'}), 400

        # Create embedding for the user input
        emb_resp = client.embeddings.create(
            model='text-embedding-3-small',
            input=user_input
        )
        user_embedding = emb_resp.data[0].embedding

        # Fetch vector rows from DB
        conn = get_db_connection()
        cursor = conn.cursor()
        cursor.execute("""
            SELECT CHUNK_ID, OPENAI_CHUNK, EMBEDDING, ISNULL(COLUMN_NAMES, '') AS COLUMN_NAMES, T1.TABLE_NAME
            FROM VECTOR_STORE T1
            LEFT JOIN COLUMN_NAMES T2 ON T1.TABLE_NAME = T2.TABLE_NAME
            WHERE EMBEDDING IS NOT NULL
        """)

        rows = cursor.fetchall()

        scored_chunks = []
        for row in rows:
            try:
                db_embedding = json.loads(row.EMBEDDING)
            except Exception:
                # If EMBEDDING is already a list/array
                db_embedding = row.EMBEDDING

            # Compute cosine similarity
            db_vec = np.array(db_embedding, dtype=float)
            user_vec = np.array(user_embedding, dtype=float)
            # guard against zero norms
            if np.linalg.norm(db_vec) == 0 or np.linalg.norm(user_vec) == 0:
                score = 0.0
            else:
                score = float(np.dot(user_vec, db_vec) / (np.linalg.norm(user_vec) * np.linalg.norm(db_vec)))

            scored_chunks.append({
                'chunk_id': row.CHUNK_ID,
                'chunk_text': row.OPENAI_CHUNK,
                'column_names': row.COLUMN_NAMES,
                'table_name': row.TABLE_NAME,
                'score': score
            })

        # Pick top K
        top_chunks = sorted(scored_chunks, key=lambda x: x['score'], reverse=True)[:top_k]

        RAG_CONTEXT = "\n".join(
            f"- Column: {c['column_names']} | Context: {c['chunk_text']}" for c in top_chunks
        )

        # Load prompt template
        try:
            with open('generate_SQL.md', 'r', encoding='utf-8') as f:
                sql_prompt_template = f.read()
        except FileNotFoundError:
            cursor.close()
            conn.close()
            return jsonify({'status': 'error', 'message': 'generate_SQL.md template not found'}), 500

        final_prompt = sql_prompt_template.replace('{{USER_INPUT}}', user_input).replace('{{RAG_CONTEXT}}', RAG_CONTEXT).replace('{{DB_SCHEMA}}', DB_NAME or '')

        response = client.chat.completions.create(
            model='gpt-4o-mini',
            messages=[{'role': 'system', 'content': final_prompt}],
            temperature=0
        )

        generated_sql = response.choices[0].message.content

        cursor.close()
        conn.close()

        return jsonify({
            'status': 'SUCCESS',
            'generated_sql': generated_sql,
            'top_chunks': top_chunks
        }), 200

    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

@app.route('/api/execute_sql', methods=['POST'])
def execute_sql():
    """Execute SQL query and return results."""
    try:
        payload = request.get_json() or {}
        sql_query = payload.get('sql_query', '')

        if not sql_query:
            return jsonify({'status': 'error', 'message': 'sql_query is required'}), 400

        conn = get_db_connection()
        cursor = conn.cursor()

        # Execute the SQL query
        cursor.execute(sql_query)
        
        # If it's a SELECT query, fetch results
        if sql_query.strip().upper().startswith('SELECT'):
            rows = cursor.fetchall()
            columns = [desc[0] for desc in cursor.description]
            results = [dict(zip(columns, row)) for row in rows]
        else:
            conn.commit()
            results = [{'status': 'Query executed successfully'}]

        cursor.close()
        conn.close()

        return jsonify({
            'status': 'SUCCESS',
            'results': results
        }), 200

    except Exception as e:
        return jsonify({'status': 'error', 'message': str(e)}), 500

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
