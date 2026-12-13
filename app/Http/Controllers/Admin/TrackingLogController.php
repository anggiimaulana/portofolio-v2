<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Services\Security\AuditTrackerService;
use App\Support\SearchSanitizer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class TrackingLogController extends Controller
{
    public function __construct(
        private readonly AuditTrackerService $tracker,
    ) {}

    public function index(Request $request): Response
    {
        $tab = in_array($request->query('tab'), ['admin', 'guest', 'errors'], true) ? $request->query('tab') : 'admin';
        $q = trim((string) $request->query('q', ''));
        $action = trim((string) $request->query('action', ''));
        $status = trim((string) $request->query('status', ''));
        $actorType = trim((string) $request->query('actor_type', ''));
        $sort = (string) $request->query('sort', 'latest');
        $perPage = min(100, max(10, (int) $request->query('per_page', 20)));

        if ($tab === 'admin') {
            $query = DB::table('admin_audit_logs')
                ->leftJoin('users', 'admin_audit_logs.user_id', '=', 'users.id')
                ->select('admin_audit_logs.*', 'users.name as user_name', 'users.email as user_email');
            if ($q !== '') {
                $query->where(fn ($s) => $s->where('summary', 'like', "%{$q}%")->orWhere('action', 'like', "%{$q}%")->orWhere('ip_address', 'like', "%{$q}%"));
            }
            if ($action !== '') {
                $query->where('admin_audit_logs.action', $action);
            }
            $sort === 'oldest' ? $query->orderBy('admin_audit_logs.id') : $query->orderByDesc('admin_audit_logs.id');
            $logs = $query->paginate($perPage)->withQueryString();
            $availableActions = DB::table('admin_audit_logs')->distinct()->orderBy('action')->pluck('action');
        } elseif ($tab === 'guest') {
            $query = DB::table('guest_activity_logs');
            if ($q !== '') {
                $query->where(fn ($s) => $s->where('path', 'like', "%{$q}%")->orWhere('action', 'like', "%{$q}%")->orWhere('user_agent', 'like', "%{$q}%"));
            }
            if ($action !== '') {
                $query->where('action', $action);
            }
            if ($status !== '' && is_numeric($status)) {
                $query->where('status_code', (int) $status);
            }
            $sort === 'oldest' ? $query->orderBy('id') : $query->orderByDesc('id');
            $logs = $query->paginate($perPage)->withQueryString();
            $availableActions = DB::table('guest_activity_logs')->distinct()->orderBy('action')->pluck('action');
        } else {
            $query = DB::table('error_logs');
            if ($q !== '') {
                $query->where(fn ($s) => $s->where('reference_id', 'like', "%{$q}%")->orWhere('message', 'like', "%{$q}%")->orWhere('path', 'like', "%{$q}%"));
            }
            if ($actorType !== '') {
                $query->where('actor_type', $actorType);
            }
            if ($status === 'unresolved') {
                $query->where('is_resolved', false);
            } elseif ($status === 'resolved') {
                $query->where('is_resolved', true);
            }
            $sort === 'oldest' ? $query->orderBy('id') : $query->orderByDesc('id');
            $logs = $query->paginate($perPage)->withQueryString();
            $availableActions = collect();
        }

        return Inertia::render('Admin/Logs/Index', [
            'tab' => $tab,
            'logs' => $logs,
            'availableActions' => $availableActions,
            'counts' => [
                'admin' => DB::table('admin_audit_logs')->count(),
                'guest' => DB::table('guest_activity_logs')->count(),
                'errors_total' => DB::table('error_logs')->count(),
                'errors_unresolved' => DB::table('error_logs')->where('is_resolved', false)->count(),
            ],
            'filters' => [
                'tab' => $tab,
                'q' => $q,
                'action' => $action,
                'status' => $status,
                'actor_type' => $actorType,
                'sort' => $sort,
                'per_page' => $perPage,
            ],
            'seo' => ['title' => 'Tracking & Audit Logs', 'robots' => 'noindex, nofollow'],
        ]);
    }

    public function resolveError(Request $request, int $id): RedirectResponse
    {
        $row = DB::table('error_logs')->where('id', $id)->first();
        if (! $row) {
            abort(404);
        }

        $next = ! $row->is_resolved;
        DB::table('error_logs')->where('id', $id)->update([
            'is_resolved' => $next,
            'resolved_at' => $next ? now() : null,
        ]);

        $this->tracker->logAdmin('update', ($next ? 'Resolved' : 'Reopened')." error incident {$row->reference_id}", 'ErrorLog', $id, null, null, $request);

        return back()->with('success', 'Status incident log berhasil diperbarui.');
    }

    public function exportCsv(Request $request): StreamedResponse
    {
        $tab = in_array($request->query('tab'), ['admin', 'guest', 'errors'], true) ? $request->query('tab') : 'admin';
        $table = match ($tab) {
            'guest' => 'guest_activity_logs',
            'errors' => 'error_logs',
            default => 'admin_audit_logs',
        };

        $rows = DB::table($table)->orderByDesc('id')->limit(2000)->get();
        $filename = "tracking-logs-{$tab}-".now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows) {
            $out = fopen('php://output', 'w');
            if ($rows->isNotEmpty()) {
                $first = (array) $rows->first();
                fputcsv($out, array_keys($first));
                foreach ($rows as $r) {
                    fputcsv($out, array_map(fn ($v) => SearchSanitizer::neutralizeCsvCell($v), (array) $r));
                }
            }
            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }
}
