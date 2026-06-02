import os
import glob

def fix_currency():
    src_dir = r"c:\Users\Fahida\Desktop\Rivelis\Frontend\Frontend\src\pages"
    files = glob.glob(os.path.join(src_dir, "*.jsx"))
    
    for f in files:
        with open(f, 'r', encoding='utf-8') as file:
            content = file.read()
        
        if 'minimumFractionDigits: 0,' in content and 'maximumFractionDigits: 0,' not in content:
            content = content.replace('minimumFractionDigits: 0,', 'minimumFractionDigits: 0,\n    maximumFractionDigits: 0,')
            with open(f, 'w', encoding='utf-8') as file:
                file.write(content)
            print(f"Fixed {os.path.basename(f)}")

if __name__ == "__main__":
    fix_currency()
