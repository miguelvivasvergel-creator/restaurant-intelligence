import os
import glob

def fix_tofixed():
    src_dir = r"c:\Users\Fahida\Desktop\Rivelis\Frontend\Frontend\src\pages"
    files = glob.glob(os.path.join(src_dir, "*.jsx"))
    
    replacement = """const formatCurrency = (val) => {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
  }).format(val || 0);
};"""

    for f in files:
        with open(f, 'r', encoding='utf-8') as file:
            content = file.read()
        
        # Match standard line: const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;
        target = "const formatCurrency = (value) => `$${Number(value || 0).toFixed(2)}`;"
        if target in content:
            content = content.replace(target, replacement)
            with open(f, 'w', encoding='utf-8') as file:
                file.write(content)
            print(f"Fixed formatCurrency in {os.path.basename(f)}")
        
        # Dashboard specific
        if os.path.basename(f) == "Dashboard.jsx":
            target2 = "return `$${Number(value || 0).toFixed(2)}`;"
            replacement2 = """return new Intl.NumberFormat('es-CO', {
      style: 'currency', currency: 'COP', minimumFractionDigits: 0, maximumFractionDigits: 0
    }).format(value || 0);"""
            if target2 in content:
                content = content.replace(target2, replacement2)
                with open(f, 'w', encoding='utf-8') as file:
                    file.write(content)
                print(f"Fixed Dashboard.jsx inline format")

if __name__ == "__main__":
    fix_tofixed()
