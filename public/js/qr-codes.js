// QR Codes Management JavaScript
async function viewQRDetails(qrId) {
    try {
        const response = await fetch(`/api/qr-codes/${qrId}`);
        const data = await response.json();

        if (data.success) {
            const qr = data.data;
            const content = document.getElementById('qrDetailsContent');
            
            let redemptionsHtml = '';
            if (qr.redemptions && qr.redemptions.length > 0) {
                redemptionsHtml = qr.redemptions.map(redemption => `
                    <div class="mb-2 p-2 border rounded">
                        <strong>${redemption.customer_email}</strong><br>
                        <small class="text-muted">${new Date(redemption.created_at).toLocaleString()}</small>
                    </div>
                `).join('');
            } else {
                redemptionsHtml = '<p class="text-muted">No redemptions</p>';
            }

            content.innerHTML = `
                <div class="row">
                    <div class="col-12">
                        <table class="table table-sm">
                            <tr>
                                <th>QR Code:</th>
                                <td><strong>${qr.unique_code}</strong></td>
                            </tr>
                            <tr>
                                <th>Points:</th>
                                <td>${qr.points}</td>
                            </tr>
                            <tr>
                                <th>Status:</th>
                                <td>
                                    <span class="status-badge status-${qr.status}">
                                        ${qr.status.charAt(0).toUpperCase() + qr.status.slice(1)}
                                    </span>
                                </td>
                            </tr>
                            <tr>
                                <th>Created:</th>
                                <td>${new Date(qr.created_at).toLocaleString()}</td>
                            </tr>
                            <tr>
                                <th>Redemptions:</th>
                                <td>${redemptionsHtml}</td>
                            </tr>
                        </table>
                    </div>
                </div>
            `;

            new bootstrap.Modal(document.getElementById('qrDetailsModal')).show();
        }
    } catch (error) {
        showAlert('Failed to load QR code details: ' + error.message, 'danger');
    }
}

function showUpdatePointsModal(qrId, currentPoints) {
    document.getElementById('updateQrId').value = qrId;
    document.getElementById('updatePointsValue').value = currentPoints;
    new bootstrap.Modal(document.getElementById('updatePointsModal')).show();
}

document.addEventListener('DOMContentLoaded', function() {
    const updatePointsForm = document.getElementById('updatePointsForm');
    
    if (updatePointsForm) {
        updatePointsForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const qrId = document.getElementById('updateQrId').value;
            const points = parseInt(document.getElementById('updatePointsValue').value);

            try {
                const response = await fetch(`/api/qr-codes/${qrId}/points`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ points })
                });

                const data = await response.json();

                if (data.success) {
                    showAlert('Points updated successfully!', 'success');
                    bootstrap.Modal.getInstance(document.getElementById('updatePointsModal')).hide();
                    setTimeout(() => {
                        window.location.reload();
                    }, 1000);
                } else {
                    throw new Error(data.error || 'Update failed');
                }
            } catch (error) {
                showAlert('Failed to update points: ' + error.message, 'danger');
            }
        });
    }
});

async function deleteQRCode(qrId) {
    if (!confirm('Are you sure you want to delete this QR code? This action cannot be undone.')) {
        return;
    }

    try {
        const response = await fetch(`/api/qr-codes/${qrId}`, {
            method: 'DELETE'
        });

        const data = await response.json();

        if (data.success) {
            showAlert('QR code deleted successfully!', 'success');
            setTimeout(() => {
                window.location.reload();
            }, 1000);
        } else {
            throw new Error(data.error || 'Delete failed');
        }
    } catch (error) {
        showAlert('Failed to delete QR code: ' + error.message, 'danger');
    }
}

function exportCSV() {
    showAlert('CSV export feature will be implemented soon!', 'info');
}

function printSelected() {
    showAlert('Print feature will be implemented soon!', 'info');
}