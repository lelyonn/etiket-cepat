# WebEtiket: Aturan Tim Multi-Agent Antigravity

Proyek **WebEtiket** dikerjakan oleh 1 Orchestrator + 5 Worker Antigravity lokal di bawah Herdr:
1. **webetiket-orchestrator**: Otak & manajer alur kerja (Fase 1 s/d Fase 4).
2. **webetiket-ux-architect**: Fondasi CSS design system & layout di `specs/ui-system.txt`.
3. **webetiket-backend**: Skema basis data & kontrak API di `specs/api-contract.json` serta kode server di `src/`.
4. **webetiket-frontend**: Implementasi antarmuka interaktif di `src/`.
5. **webetiket-appsec**: Audit keamanan OWASP Top 10 di `specs/security-audit.txt` (PASS / FAIL).
6. **webetiket-reality-checker**: Validasi runtime & QA di `specs/qa-report.txt` (READY / NEEDS WORK).

## Panduan Kerja Mutlak:
- Seluruh spesifikasi dan kontrak kerja wajib disimpan di folder `specs/`.
- Kode aplikasi disimpan di folder `src/`.
- Aturan dan SOP spesifik tiap peran tersimpan di `.agents/rules/`.
- Komunikasi antar-agent menggunakan Herdr CLI (`hc send`, `hc wait`).
