<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function (): void {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Autonomous Drip Scheduler & GSC Inspection Workers (Hostinger 1-minute cronjob compatible)
Schedule::command('blog:compose-batches --limit=2')->everyMinute()->withoutOverlapping();
Schedule::command('blog:publish-due --limit=5')->everyMinute()->withoutOverlapping();
Schedule::command('blog:inspect-gsc --limit=20')->everyFourHours()->withoutOverlapping();
