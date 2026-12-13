@extends('errors::minimal', ['status' => isset($exception) && method_exists($exception, 'getStatusCode') ? $exception->getStatusCode() : 400])
@section('title', 'Kendala Permintaan')
@section('message', 'Permintaan tidak dapat diproses saat ini. Silakan periksa kembali alamat URL atau kembali ke beranda.')
