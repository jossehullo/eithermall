import { NextResponse } from 'next/server';

const GATEWAY_URL = 'http://192.168.100.13:4875';

export async function GET(request: Request) {
  try {
    const cookieHeader = request.headers.get('cookie') || '';

    const token = cookieHeader.match(/(?:^|;\s*)eithermall_admin_session=([^;]+)/)?.[1];

    const response = await fetch(`${GATEWAY_URL}/gateway/admin/status`, {
      headers: token
        ? {
            Cookie: `eithermall_admin_session=${token}`,
          }
        : {},
      cache: 'no-store',
    });

    const data = await response.json();

    return NextResponse.json(data, {
      status: response.status,
    });
  } catch (error) {
    console.error('[Backoffice Gateway] Connection error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Could not connect to the shop Gateway.',
      },
      { status: 503 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get('origin');
    const requestUrl = new URL(request.url);

    if (origin && origin !== requestUrl.origin) {
      return NextResponse.json(
        { success: false, message: 'Invalid request origin.' },
        { status: 403 }
      );
    }

    const body = await request.json();

    const response = await fetch(`${GATEWAY_URL}/gateway/admin/login`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
      cache: 'no-store',
    });

    const data = await response.json();

    const nextResponse = NextResponse.json(data, {
      status: response.status,
    });

    if (response.ok) {
      const setCookie = response.headers.get('set-cookie');
      const token = setCookie?.match(/eithermall_admin_session=([^;]+)/)?.[1];

      if (token) {
        nextResponse.cookies.set('eithermall_admin_session', token, {
          httpOnly: true,
          secure: process.env.NODE_ENV === 'production',
          sameSite: 'strict',
          path: '/',
          maxAge: 8 * 60 * 60,
        });
      }
    }

    return nextResponse;
  } catch (error) {
    console.error('[Backoffice Gateway] Login error:', error);

    return NextResponse.json(
      {
        success: false,
        message: 'Could not sign in to the Gateway.',
      },
      { status: 500 }
    );
  }
}
