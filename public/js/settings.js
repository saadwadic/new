document.addEventListener('DOMContentLoaded', function() {
    const pointValueInput = document.getElementById('pointValue');
    const pointsConfigForm = document.getElementById('pointsConfigForm');
    
    if (pointValueInput) {
        pointValueInput.addEventListener('input', (e) => {
            document.getElementById('pointValueDisplay').textContent = e.target.value;
        });
    }
    
    if (pointsConfigForm) {
        pointsConfigForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const pointValue = parseFloat(document.getElementById('pointValue').value);
            const submitBtn = e.target.querySelector('button[type="submit"]');

            try {
                submitBtn.disabled = true;
                submitBtn.innerHTML = 'Saving...';

                const response = await fetch('/api/admin/points-config', {
                    method: 'PUT',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ point_value: pointValue })
                });

                const data = await response.json();

                if (data.success) {
                    showAlert('Points configuration updated successfully!', 'success');
                } else {
                    throw new Error(data.error || 'Update failed');
                }
            } catch (error) {
                showAlert('Failed to update points configuration: ' + error.message, 'danger');
            } finally {
                submitBtn.disabled = false;
                submitBtn.innerHTML = 'Save Configuration';
            }
        });
    }
});

function getCookie(name) {
    const value = `; ${document.cookie}`;
    const parts = value.split(`; ${name}=`);
    if (parts.length === 2) return parts.pop().split(';').shift();
}