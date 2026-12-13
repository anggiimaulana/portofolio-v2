<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('educations', function (Blueprint $table) {
            if (! Schema::hasColumn('educations', 'gpa_max')) {
                $table->string('gpa_max', 20)->nullable()->after('gpa');
            }
            if (! Schema::hasColumn('educations', 'description_en')) {
                $table->string('description_en', 600)->nullable()->after('show_gpa');
            }
            if (! Schema::hasColumn('educations', 'description_id')) {
                $table->string('description_id', 600)->nullable()->after('description_en');
            }
        });

        // Non-destructively split any legacy combined GPA string like "3.90 / 4.00" into gpa & gpa_max
        $rows = DB::table('educations')->whereNotNull('gpa')->get(['id', 'gpa', 'gpa_max']);
        foreach ($rows as $row) {
            $raw = trim((string) $row->gpa);
            if ($raw !== '' && str_contains($raw, '/') && empty($row->gpa_max)) {
                [$val, $max] = array_map('trim', explode('/', $raw, 2));
                if ($val !== '' && $max !== '') {
                    DB::table('educations')->where('id', $row->id)->update([
                        'gpa' => $val,
                        'gpa_max' => $max,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::table('educations', function (Blueprint $table) {
            $cols = array_filter(['gpa_max', 'description_en', 'description_id'], fn ($c) => Schema::hasColumn('educations', $c));
            if (! empty($cols)) {
                $table->dropColumn($cols);
            }
        });
    }
};
