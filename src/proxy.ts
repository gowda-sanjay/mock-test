import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { getSupabasePublicConfig } from "@/lib/supabase/public-config";

function redirectWithCookies(
  request: NextRequest,
  destination: string,
  response: NextResponse,
) {
  const redirectResponse = NextResponse.redirect(
    new URL(destination, request.url),
  );
  response.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabasePublicConfig();
  const supabase = createServerClient(
    url,
    key,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => {
            request.cookies.set(name, value);
          });
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    const loginUrl = new URL("/login", request.url);
    loginUrl.searchParams.set("next", request.nextUrl.pathname);
    return redirectWithCookies(request, `${loginUrl.pathname}${loginUrl.search}`, response);
  }

  const { data: profile, error } = await supabase
    .from("profiles")
    .select("role, is_active")
    .eq("id", user.id)
    .maybeSingle();

  if (error || !profile) {
    return redirectWithCookies(request, "/", response);
  }
  if (!profile.is_active) {
    const { error: signOutError } = await supabase.auth.signOut();
    if (signOutError) {
      console.error("Inactive account session could not be cleared", {
        code: signOutError.code,
      });
    }
    return redirectWithCookies(request, "/login", response);
  }

  const path = request.nextUrl.pathname;
  if (path.startsWith("/admin") && profile.role !== "super_admin") {
    return redirectWithCookies(request, "/student/dashboard", response);
  }
  if (
    (path.startsWith("/student") || path.startsWith("/exam")) &&
    profile.role !== "student"
  ) {
    return redirectWithCookies(request, "/admin/dashboard", response);
  }

  return response;
}

export const config = {
  matcher: ["/admin/:path*", "/student/:path*", "/exam/:path*"],
};
