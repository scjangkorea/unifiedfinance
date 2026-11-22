document.addEventListener('DOMContentLoaded', () => {
    const dataManageBtn = document.getElementById('dataManageBtn');
    const dataManageModal = document.getElementById('dataManageModal');
    const closeDataManageBtn = document.getElementById('closeDataManageBtn');
    const backupDataBtn = document.getElementById('backupDataBtn');
    const restoreDataBtn = document.getElementById('restoreDataBtn');
    const restoreFileInput = document.getElementById('restoreFileInput');

    if (!dataManageBtn || !dataManageModal) return;

    dataManageBtn.addEventListener('click', () => {
        dataManageModal.style.display = 'flex';
    });

    closeDataManageBtn.addEventListener('click', () => {
        dataManageModal.style.display = 'none';
    });

    // Backup
    backupDataBtn.addEventListener('click', () => {
        try {
            const dataToBackup = {};
            for (let i = 0; i < localStorage.length; i++) {
                const key = localStorage.key(i);
                dataToBackup[key] = localStorage.getItem(key);
            }
            
            const dataStr = JSON.stringify(dataToBackup, null, 2);
            const blob = new Blob([dataStr], { type: 'application/json' });
            const url = URL.createObjectURL(blob);
            
            const a = document.createElement('a');
            a.href = url;
            const dateStr = typeof getLocalDateCompact === 'function'
                ? getLocalDateCompact()
                : new Date().toISOString().slice(0, 10).replace(/-/g, '');
            a.download = `dashboard_backup_${dateStr}.json`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            
            alert('데이터 백업 파일이 성공적으로 저장되었습니다.');
        } catch (e) {
            console.error(e);
            alert('백업 중 오류가 발생했습니다.');
        }
    });

    // Restore
    restoreDataBtn.addEventListener('click', () => {
        restoreFileInput.click();
    });

    restoreFileInput.addEventListener('change', (e) => {
        const file = e.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (event) => {
            try {
                const restoredData = JSON.parse(event.target.result);
                
                if (confirm('파일의 데이터로 브라우저 데이터를 덮어쓰시겠습니까?\n(기존 데이터는 삭제되며, 이 작업은 되돌릴 수 없습니다.)')) {
                    // Optional: clear existing data? Usually yes, to avoid orphan keys, but let's just overwrite existing/new.
                    // Actually, clearing ensures it perfectly matches the backup.
                    localStorage.clear();
                    
                    for (const key in restoredData) {
                        localStorage.setItem(key, restoredData[key]);
                    }
                    
                    alert('데이터 복원이 완료되었습니다. 변경사항을 적용하기 위해 페이지를 새로고침합니다.');
                    location.reload();
                }
            } catch (error) {
                console.error(error);
                alert('잘못된 백업 파일이거나 데이터를 읽을 수 없습니다.');
            }
            
            // Reset input so the same file can be selected again if needed
            restoreFileInput.value = '';
        };
        reader.readAsText(file);
    });
});
