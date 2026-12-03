/**
 * Cloudflare Pages Function: /api/sync
 * Sinkronisasi Ruang Riset Bersama (Shared Research Room) antar-perangkat tim Kiara
 * Mendukung Cloudflare D1 binding (env.DB) dengan fallback responsif.
 */

export async function onRequestGet({ request, env }) {
  const url = new URL(request.url);
  const room = (url.searchParams.get('room') || '').trim().toUpperCase();

  if (!room) {
    return new Response(
      JSON.stringify({ success: false, error: 'Parameter room wajib diisi.' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }

  try {
    if (!env.DB) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'D1_NOT_CONFIGURED',
          error: 'Database cloud (Cloudflare D1 binding "DB") belum dikonfigurasi di Cloudflare Pages Dashboard.'
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Pastikan tabel siap
    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS shared_rooms (
        room TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ).run();

    const result = await env.DB.prepare(
      'SELECT data, updated_at FROM shared_rooms WHERE room = ?'
    ).bind(room).first();

    if (result && result.data) {
      return new Response(
        JSON.stringify({
          success: true,
          room,
          updatedAt: result.updated_at,
          data: JSON.parse(result.data)
        }),
        { headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        room,
        data: null,
        message: 'Ruang riset belum memiliki data tersimpan di cloud.'
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

export async function onRequestPost({ request, env }) {
  try {
    const body = await request.json();
    const room = String(body.room || '').trim().toUpperCase();
    const data = body.data;

    if (!room || !data) {
      return new Response(
        JSON.stringify({ success: false, error: 'Data room dan payload wajib disertakan.' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    if (!env.DB) {
      return new Response(
        JSON.stringify({
          success: false,
          code: 'D1_NOT_CONFIGURED',
          error: 'Database cloud (Cloudflare D1 binding "DB") belum dikonfigurasi di Cloudflare Pages Dashboard.'
        }),
        { status: 503, headers: { 'Content-Type': 'application/json' } }
      );
    }

    await env.DB.prepare(
      `CREATE TABLE IF NOT EXISTS shared_rooms (
        room TEXT PRIMARY KEY,
        data TEXT NOT NULL,
        updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )`
    ).run();

    const jsonStr = JSON.stringify(data);
    await env.DB.prepare(
      `INSERT INTO shared_rooms (room, data, updated_at)
       VALUES (?, ?, CURRENT_TIMESTAMP)
       ON CONFLICT(room) DO UPDATE SET data = excluded.data, updated_at = CURRENT_TIMESTAMP`
    ).bind(room, jsonStr).run();

    return new Response(
      JSON.stringify({
        success: true,
        room,
        message: `Data ruang ${room} berhasil disimpan ke cloud.`
      }),
      { headers: { 'Content-Type': 'application/json' } }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({ success: false, error: err.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
