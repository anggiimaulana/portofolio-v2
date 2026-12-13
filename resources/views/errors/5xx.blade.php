@extends('errors::minimal', ['status' => isset($exception) && method_exists($exception, 'getStatusCode') ? $exception->getStatusCode() : 500])
@section('title', 'Gangguan Layanan Server')
@section('message', 'Terjadi kendala sementara di sisi server. Silakan muat ulang halaman dalam beberapa saat atau hubungi kami.')
