import oracledb
import os

QUERIES = [
    {
        "title": "1. Todas las tablas",
        "sql": "SELECT table_name FROM user_tables ORDER BY table_name"
    },
    {
        "title": "2. Columnas de cada tabla",
        "sql": "SELECT table_name, column_name, data_type, data_length, nullable, data_default FROM user_tab_columns ORDER BY table_name, column_id"
    },
    {
        "title": "3. Primary keys y Foreign keys",
        "sql": "SELECT constraint_name, constraint_type, table_name, search_condition, r_constraint_name, status FROM user_constraints WHERE constraint_type IN ('P','R','U','C') ORDER BY table_name"
    },
    {
        "title": "4. Secuencias existentes",
        "sql": "SELECT sequence_name, min_value, max_value, increment_by, last_number FROM user_sequences"
    },
    {
        "title": "5. Triggers existentes",
        "sql": "SELECT trigger_name, table_name, trigger_type, triggering_event, status FROM user_triggers"
    },
    {
        "title": "6. Procedures y Functions",
        "sql": "SELECT object_name, object_type, status FROM user_objects WHERE object_type IN ('PROCEDURE','FUNCTION','PACKAGE','PACKAGE BODY') ORDER BY object_type"
    },
    {
        "title": "7. Vistas existentes",
        "sql": "SELECT view_name FROM user_views"
    },
    {
        "title": "8. Índices",
        "sql": "SELECT index_name, table_name, uniqueness FROM user_indexes ORDER BY table_name"
    }
]

def format_row(row):
    return " | ".join([str(item).replace("\n", " ").strip() if item is not None else "NULL" for item in row])

def generate_report():
    try:
        conn = oracledb.connect(user="RIVELIS_USER", password="RivelisSecure2026_X9", dsn="localhost:1521/XE")
        cur = conn.cursor()
        
        report_lines = ["# Diagnóstico de Base de Datos Oracle (Rivelys)\n"]
        
        for q in QUERIES:
            report_lines.append(f"## {q['title']}\n")
            try:
                cur.execute(q['sql'])
                columns = [col[0] for col in cur.description]
                report_lines.append("| " + " | ".join(columns) + " |")
                report_lines.append("|" + "|".join(["---" for _ in columns]) + "|")
                
                rows = cur.fetchall()
                if not rows:
                    report_lines.append("*Sin resultados*\n")
                else:
                    for row in rows:
                        report_lines.append("| " + format_row(row) + " |")
                report_lines.append("\n")
            except Exception as e:
                report_lines.append(f"**Error ejecutando consulta:** {e}\n\n")
        
        # Save to artifact directory
        artifact_path = r"C:\Users\Fahida\.gemini\antigravity-ide\brain\8d2c37bb-1b7d-4e22-ac9b-56e3a0380930\database_diagnostic.md"
        with open(artifact_path, "w", encoding="utf-8") as f:
            f.write("\n".join(report_lines))
        
        print("Report generated successfully.")
    except Exception as e:
        print(f"Connection failed: {e}")

if __name__ == "__main__":
    generate_report()
