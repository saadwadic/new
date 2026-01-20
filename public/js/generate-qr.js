document.addEventListener('DOMContentLoaded', function() {
    const bulkQrForm = document.getElementById('bulkQrForm');
    
    if (bulkQrForm) {
        bulkQrForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            const quantity = parseInt(document.getElementById('quantity').value);
            const points = parseInt(document.getElementById('points').value);
            const generateBtn = document.getElementById('generateBtn');

            try {
                generateBtn.disabled = true;
                generateBtn.innerHTML = '<i class="fas fa-spinner fa-spin me-2"></i>Generating...';

                const statusDiv = document.getElementById('generationStatus');
                statusDiv.innerHTML = `
                    <div class="alert alert-info">
                        <i class="fas fa-sync-alt fa-spin me-2"></i>
                        Generating ${quantity} QR codes with ${points} points each...
                    </div>
                `;

                const response = await fetch('/api/qr-codes/generate-bulk', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                    },
                    body: JSON.stringify({ quantity, points })
                });

                const data = await response.json();

                if (data.success) {
                    statusDiv.innerHTML = `
                        <div class="alert alert-success">
                            <i class="fas fa-check-circle me-2"></i>
                            Successfully generated ${data.count} QR codes!
                            <br><small>You can view them in the <a href="/admin/qr-codes">QR Codes</a> section.</small>
                        </div>
                    `;

                    // Reset form
                    document.getElementById('bulkQrForm').reset();
                } else {
                    throw new Error(data.error || 'Generation failed');
                }

            } catch (error) {
                document.getElementById('generationStatus').innerHTML = `
                    <div class="alert alert-danger">
                        <i class="fas fa-exclamation-circle me-2"></i>
                        Failed to generate QR codes: ${error.message}
                    </div>
                `;
            } finally {
                generateBtn.disabled = false;
                generateBtn.innerHTML = '<i class="fas fa-qrcode me-2"></i>Generate QR Codes';
            }
        });
    }
});