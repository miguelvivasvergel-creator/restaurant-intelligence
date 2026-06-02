import os
import ast

models_dir = r"c:\Users\Fahida\Desktop\Rivelis\Backend\app\models"
for root, _, files in os.walk(models_dir):
    for file in files:
        if file.endswith('.py') and file != "__init__.py":
            path = os.path.join(root, file)
            with open(path, 'r', encoding='utf-8') as f:
                content = f.read()
            tree = ast.parse(content)
            print(f"--- {file} ---")
            for node in ast.walk(tree):
                if isinstance(node, ast.ClassDef):
                    print(f"Class: {node.name}")
                    for item in node.body:
                        if isinstance(item, ast.Assign) and len(item.targets) == 1:
                            target = item.targets[0]
                            if isinstance(target, ast.Name):
                                print(f"  - {target.id}")
